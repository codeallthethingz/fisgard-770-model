import * as THREE from 'three';
import { usesTouch } from '../../screen-kind';

const [count, reach] = [usesTouch ? 260 : 900, 9];

/** Specks that drift round the player and light up where the sun shines in. */
export class DustMotes {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, () => Math.random() * reach), 3));
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { seconds: { value: 0 }, pixelsHigh: { value: 800 }, sunShadow: { value: null }, toSun: { value: new THREE.Matrix4() }, sunColour: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        uniform float seconds, pixelsHigh; uniform mat4 toSun; uniform sampler2D sunShadow; uniform vec3 sunColour;
        varying vec3 colour;
        void main() {
          float own = float( gl_VertexID );
          vec3 drift = vec3( 0.07 * sin( own + seconds * 0.21 ) + seconds * 0.03, 0.09 * sin( own * 1.7 + seconds * 0.33 ), 0.08 * cos( own * 2.3 + seconds * 0.17 ) );
          vec3 place = mod( position + drift - cameraPosition, ${reach}.0 ) - ${(reach / 2).toFixed(1)} + cameraPosition;
          vec4 seen = viewMatrix * vec4( place, 1.0 );
          gl_Position = projectionMatrix * seen;
          vec4 q = toSun * vec4( place, 1.0 );
          vec3 s = q.xyz / q.w;
          float lit = step( s.z, textureLod( sunShadow, s.xy, 0.0 ).r );
          float edge = 1.0 - smoothstep( 3.0, 4.5, length( place - cameraPosition ) );
          colour = ( sunColour * 0.055 * lit + 0.02 ) * edge * ( 0.6 + 0.4 * sin( own * 5.0 + seconds * 1.3 ) );
          gl_PointSize = clamp( 0.0075 * pixelsHigh / max( 0.3, - seen.z ), 1.0, 9.0 );
        }`,
      fragmentShader: 'varying vec3 colour; void main() { vec2 from = gl_PointCoord - 0.5; gl_FragColor = vec4( colour * smoothstep( 0.5, 0.1, length( from ) ), 1.0 ); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  update(seconds: number, pixelsHigh: number, sun: THREE.DirectionalLight) {
    const { uniforms } = this.points.material;
    uniforms.seconds.value += seconds;
    uniforms.pixelsHigh.value = pixelsHigh;
    uniforms.sunShadow.value = sun.shadow.map?.depthTexture ?? null;
    uniforms.toSun.value.copy(sun.shadow.matrix);
    uniforms.sunColour.value.copy(sun.color).multiplyScalar(sun.intensity);
  }
}
