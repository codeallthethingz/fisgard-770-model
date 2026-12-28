import * as THREE from 'three';

export const mostScorches = 20;

/** Shared by every shaded material. Places are in the world, where the building's corner is at `corner`. */
export const surroundings = {
  /** The soot of rockets: a place, with how far it reaches as the fourth number. */
  scorches: { value: Array.from({ length: mostScorches }, () => new THREE.Vector4()) },
  scorchCount: { value: 0 },
  /** One lamp under the ceiling. The others hang 7.34 m apart to the east and 6.74 m to the south. */
  firstLamp: { value: new THREE.Vector3() },
  /** 0 outside the store and outside the game. */
  lampStrength: { value: 0 },
};

export interface Shading {
  /** A picture of the floor, `metres` wide and long. */
  flooring?: { picture: THREE.Texture; metres: number };
  /** Uneven, as plaster and paint are. */
  mottled?: boolean;
  /** How much light goes on inside it and comes out again elsewhere, with its colour. */
  scatter?: THREE.ColorRepresentation;
  /** Moves the picture on each board, so that no two look the same. */
  shiftsPicture?: boolean;
}

const vertexParts = (shading: Shading) => ({
  '#include <common>': /* glsl */ `#include <common>
    varying vec3 worldPlace;`,
  '#include <uv_vertex>': /* glsl */ `#include <uv_vertex>
    ${shading.shiftsPicture ? `#if defined( USE_MAP ) && defined( USE_BATCHING )
      { vec4 corner = getBatchingMatrix( getIndirectIndex( gl_DrawID ) )[3]; vMapUv += fract( corner.xz * vec2( 0.371, 0.713 ) + corner.y * 0.57 ); }
    #endif` : ''}`,
  '#include <project_vertex>': /* glsl */ `#include <project_vertex>
    {
      vec4 own = vec4( transformed, 1.0 );
      #ifdef USE_BATCHING
        own = batchingMatrix * own;
      #endif
      #ifdef USE_INSTANCING
        own = instanceMatrix * own;
      #endif
      worldPlace = ( modelMatrix * own ).xyz;
    }`,
});

const noise = /* glsl */ `
  float randomAt( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
  float noiseAt( vec3 p ) {
    vec3 i = floor( p ), f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( randomAt( i ), randomAt( i + vec3( 1, 0, 0 ) ), f.x ), mix( randomAt( i + vec3( 0, 1, 0 ) ), randomAt( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( randomAt( i + vec3( 0, 0, 1 ) ), randomAt( i + vec3( 1, 0, 1 ) ), f.x ), mix( randomAt( i + vec3( 0, 1, 1 ) ), randomAt( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }`;

/** Light that falls round the edge of a thing, and through its thin parts, from behind. */
const scattering = /* glsl */ `
  uniform vec3 scatterColour;
  void RE_Direct_Scattering( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    vec3 before = directLight.color / lightLeft;
    float facing = dot( geometryNormal, directLight.direction );
    float wrapped = max( 0.0, saturate( ( facing + 0.45 ) / 2.1 ) - saturate( facing ) );
    float through = exp( - metresThrough * 9.0 ) * saturate( 0.35 - facing );
    float towardEye = 0.35 + pow( saturate( dot( geometryViewDir, - normalize( directLight.direction + geometryNormal * 0.35 ) ) ), 3.0 );
    float within = max( lightLeft, exp( - metresThrough * 14.0 ) );
    reflectedLight.directDiffuse += before * ( wrapped * within + through * towardEye ) * scatterColour * material.diffuseColor * RECIPROCAL_PI;
    lightLeft = 1.0;
    metresThrough = 0.0;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Scattering`;

const fragmentParts = ({ flooring, mottled, scatter }: Shading) => ({
  '#include <common>': /* glsl */ `#include <common>
    varying vec3 worldPlace;
    uniform vec4 scorches[ ${mostScorches} ];
    uniform int scorchCount;
    uniform vec3 firstLamp;
    uniform float lampStrength;
    ${flooring ? 'uniform sampler2D flooring;' : ''}
    ${mottled ? noise : ''}`,
  '#include <color_fragment>': /* glsl */ `#include <color_fragment>
    ${flooring ? /* glsl */ `
      vec3 boards = texture2D( flooring, worldPlace.xz / ${flooring.metres.toFixed(2)} ).rgb;
      diffuseColor.rgb = boards;` : ''}
    ${mottled ? 'diffuseColor.rgb *= 0.93 + 0.05 * noiseAt( worldPlace * 1.3 ) + 0.05 * noiseAt( worldPlace * 9.0 );' : ''}
    for ( int i = 0; i < ${mostScorches}; i ++ ) {
      if ( i >= scorchCount ) break;
      vec3 away = worldPlace - scorches[ i ].xyz;
      float far = length( away ) / scorches[ i ].w;
      if ( far > 1.3 ) continue;
      // Tongues of soot that reach out from the middle.
      vec3 way = normalize( away + 0.001 );
      float ragged = 0.13 * sin( way.x * 17.0 + way.y * 11.0 ) + 0.1 * sin( way.z * 23.0 - way.y * 19.0 ) + 0.07 * sin( ( way.x + way.z ) * 47.0 );
      diffuseColor.rgb *= mix( 0.05, 1.0, smoothstep( 0.35, 1.0, far + ragged ) );
    }`,
  '#include <roughnessmap_fragment>': /* glsl */ `#include <roughnessmap_fragment>
    ${flooring ? 'roughnessFactor = clamp( 0.72 - 0.9 * boards.g, 0.32, 0.65 );' : ''}`,
  '#include <shadowmap_pars_fragment>': /* glsl */ `#include <shadowmap_pars_fragment>
    #ifndef USE_SHADOWMAP
      float lightLeft = 1.0, lightLeftFromLast = 1.0, metresThrough = 0.0;
    #endif
    ${scatter === undefined ? '' : scattering}`,
  '#include <lights_fragment_begin>': /* glsl */ `#include <lights_fragment_begin>
    if ( lampStrength > 0.0 ) {
      // The pools of light under the four nearest lamps. The soft light from above has already found what is in the shade.
      vec3 fromFirst = worldPlace - firstLamp;
      vec2 nearest = floor( fromFirst.xz / vec2( 7.34, 6.74 ) );
      vec3 worldNormal = transformDirectionByInverseViewMatrix( normal, viewMatrix );
      float pools = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        vec2 lamp = ( nearest + vec2( i & 1, i >> 1 ) ) * vec2( 7.34, 6.74 );
        vec3 toLamp = vec3( lamp.x, 0.0, lamp.y ) - fromFirst;
        float square = dot( toLamp, toLamp );
        pools += ( ${scatter === undefined ? 'max( 0.0,' : '0.25 + 0.75 * max( - 0.3,'} dot( worldNormal, toLamp ) * inversesqrt( square ) ) ) / ( 1.0 + 0.28 * square );
      }
      reflectedLight.directDiffuse += vec3( 1.0, 0.88, 0.70 ) * lampStrength * pools * mix( 0.3, 1.0, lightLeftFromLast ) * diffuseColor.rgb;
    }`,
});

const replaceParts = (text: string, parts: Record<string, string>) => Object.entries(parts).reduce((whole, [from, to]) => whole.replace(from, () => to), text);
const shaded = new WeakSet<THREE.Material>();

/** Gives a material the light, the soot and the texture of the store. A second call changes nothing. */
export function shade(material: THREE.MeshStandardMaterial, shading: Shading = {}) {
  if (shaded.has(material)) return material;
  shaded.add(material);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, surroundings, shading.flooring && { flooring: { value: shading.flooring.picture } }, shading.scatter !== undefined && { scatterColour: { value: new THREE.Color(shading.scatter) } });
    shader.vertexShader = replaceParts(shader.vertexShader, vertexParts(shading));
    shader.fragmentShader = replaceParts(shader.fragmentShader, fragmentParts(shading));
  };
  // three.js shares a program between materials with the same key.
  material.customProgramCacheKey = () => ['store', !!shading.flooring, !!shading.mottled, shading.scatter !== undefined, !!shading.shiftsPicture].join();
  material.needsUpdate = true;
  return material;
}

/** Lets rockets blacken everything in these groups, and the lamps light it. */
export function shadeAll(groups: THREE.Object3D[]) {
  for (const part of groups.flatMap((group) => group.children)) if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) shade(part.material);
}

export function setScorches(scorches: THREE.Vector4[]) {
  scorches.forEach((scorch, i) => surroundings.scorches.value[i].copy(scorch));
  surroundings.scorchCount.value = scorches.length;
}
