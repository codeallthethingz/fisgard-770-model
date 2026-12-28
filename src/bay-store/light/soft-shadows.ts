import * as THREE from 'three';
import { usesTouch } from '../../screen-kind';

const [searches, samples] = usesTouch ? [5, 6] : [7, 12];

/**
 * Shadows that are sharp where a thing touches the ground and wider further away, as those of a lamp or the sun are.
 * First it looks how far away the things in the way are, then it blurs the shadow by that much. It also leaves behind how
 * thick the thing is that the light has come through, for materials that let some light pass.
 */
const softShadow = /* glsl */ `
  float grainAt( vec2 pixel ) { return fract( 52.9829189 * fract( dot( pixel, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  vec2 onDisk( int i, int count, float turn ) {
    float far = sqrt( ( float( i ) + 0.5 ) / float( count ) ), angle = float( i ) * 2.399963 + turn;
    return far * vec2( cos( angle ), sin( angle ) );
  }
  float lightLeft = 1.0;
  float lightLeftFromLast = 1.0;
  float metresThrough = 0.0;
  // three.js hands over two numbers of each light that mean something else here:
  // shadowIntensity is the length of the shadow camera in metres, shadowRadius is how much wider the blur gets over that length,
  // below zero when no light falls outside the picture of the shadows.
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 at = shadowCoord.xyz / shadowCoord.w;
    at.z += shadowBias;
    lightLeft = lightLeftFromLast = 1.0;
    metresThrough = 0.0;
    if ( any( lessThan( at, vec3( 0.0 ) ) ) || any( greaterThan( at, vec3( 1.0 ) ) ) ) return shadowRadius < 0.0 ? 0.002 : 1.0;
    shadowRadius = abs( shadowRadius );
    float phi = grainAt( gl_FragCoord.xy ) * PI2;
    float search = max( 2.0 / shadowMapSize.x, shadowRadius * min( at.z, 5.0 / shadowIntensity ) );
    float blockers = 0.0, blockerDepth = 0.0;
    for ( int i = 0; i < ${searches}; i ++ ) {
      float depth = textureLod( shadowMap, at.xy + onDisk( i, ${searches}, phi ) * search, 0.0 ).r;
      if ( depth < at.z ) { blockers ++; blockerDepth += depth; }
    }
    if ( blockers == 0.0 ) return 1.0;
    float gap = at.z - blockerDepth / blockers;
    metresThrough = gap * shadowIntensity;
    // Deep in the shade, as most of a room is.
    if ( blockers == ${searches}.0 ) return lightLeft = lightLeftFromLast = 0.002;
    float blur = max( 1.3 / shadowMapSize.x, shadowRadius * gap );
    float lit = 0.0;
    for ( int i = 0; i < ${samples}; i ++ ) lit += step( at.z, textureLod( shadowMap, at.xy + onDisk( i, ${samples}, phi ) * blur, 0.0 ).r );
    // Never quite zero, so that what the light was before can be worked out again.
    lightLeft = lightLeftFromLast = max( 0.002, lit / ${samples}.0 );
    return lightLeft;
  }`;

/** Makes every renderer with basic shadows draw soft ones. Call it before the first picture. */
export function installSoftShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes('metresThrough')) return;
  // The last of the three ways is the one for basic shadows.
  const start = chunk.lastIndexOf('float getShadow(');
  const end = chunk.indexOf('#endif', chunk.indexOf('return mix( 1.0, shadow, shadowIntensity );', start));
  if (start < 0 || end < 0) throw new Error('three.js has changed how it draws shadows');
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, start)}${softShadow}\n${chunk.slice(end)}`;
}

/** Sets what `getShadow` needs to know. `spread` is how many metres wider a shadow gets for each metre behind the thing that casts it. Outside the picture of the shadows all is lit, or dark if `darkBeyond`. */
export function setShadowSize({ shadow }: THREE.DirectionalLight, halfWidth: number, length: number, spread: number, darkBeyond = false) {
  Object.assign(shadow.camera, { left: -halfWidth, right: halfWidth, top: halfWidth, bottom: -halfWidth, near: 0, far: length });
  shadow.camera.updateProjectionMatrix();
  shadow.intensity = length;
  shadow.radius = ((darkBeyond ? -1 : 1) * length * spread) / (2 * halfWidth);
}
