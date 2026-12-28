import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { usesTouch } from '../../screen-kind';
import type { GameLight } from './game-light';

const [shadeSamples, shaftSteps] = usesTouch ? [6, 9] : [10, 16];
/** Below this many pictures a second it draws fewer points. */
const slowest = 42;

const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: `varying vec2 at;\n${common}\n${fragmentShader}`,
}));
const common = /* glsl */ `
  uniform sampler2D depths;
  uniform mat4 toEye;
  uniform vec2 pixel;
  float depthAt( vec2 uv ) { return textureLod( depths, uv, 0.0 ).r; }
  /** A place seen from the eye: x to the right, y up, -z ahead. */
  vec3 placeAt( vec2 uv, float depth ) { vec4 p = toEye * vec4( vec3( uv, depth ) * 2.0 - 1.0, 1.0 ); return p.xyz / p.w; }
  float awayAt( vec2 uv ) { return - placeAt( uv, depthAt( uv ) ).z; }
  float grain( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }`;

/** Half the size: how much is shaded by what is near it, and the light that hangs in the air. */
const shadeAndAir = /* glsl */ `
  uniform sampler2D sunShadow;
  uniform mat4 toSun, toWorld;
  uniform vec4 corners;
  uniform vec3 sunColour, sunWay, eye, firstLamp;
  uniform float seconds, airLight, lampStrength, tall;
  float openness( vec3 p, vec2 uv, float turn ) {
    vec3 right = placeAt( uv + vec2( pixel.x, 0.0 ), depthAt( uv + vec2( pixel.x, 0.0 ) ) ) - p, left = p - placeAt( uv - vec2( pixel.x, 0.0 ), depthAt( uv - vec2( pixel.x, 0.0 ) ) );
    vec3 up = placeAt( uv + vec2( 0.0, pixel.y ), depthAt( uv + vec2( 0.0, pixel.y ) ) ) - p, down = p - placeAt( uv - vec2( 0.0, pixel.y ), depthAt( uv - vec2( 0.0, pixel.y ) ) );
    // The nearer neighbour on each side lies on the same surface.
    vec3 normal = normalize( cross( abs( left.z ) < abs( right.z ) ? left : right, abs( down.z ) < abs( up.z ) ? down : up ) );
    float wide = 0.7, sum = 0.0;
    float onScreen = min( 0.22, wide * tall / - p.z );
    for ( int i = 0; i < ${shadeSamples}; i ++ ) {
      float far = ( float( i ) + 0.5 ) / ${shadeSamples}.0, angle = float( i ) * 2.399963 + turn;
      vec2 there = uv + onScreen * far * vec2( cos( angle ) * pixel.x / pixel.y, sin( angle ) );
      vec3 toward = placeAt( there, depthAt( there ) ) - p;
      float square = dot( toward, toward );
      float near = max( 0.0, 1.0 - square / ( wide * wide ) );
      sum += near * max( 0.0, dot( toward, normal ) - 0.012 - 0.004 * - p.z ) / ( square + 0.01 );
    }
    return clamp( 1.0 - sum * 0.75 / ${shadeSamples}.0, 0.0, 1.0 );
  }
  float inSun( vec3 world ) {
    vec4 q = toSun * vec4( world, 1.0 );
    vec3 s = q.xyz / q.w;
    if ( any( lessThan( s, vec3( 0.0 ) ) ) || any( greaterThan( s, vec3( 1.0 ) ) ) ) return 0.0;
    // Only the dust in the store shows the light.
    if ( any( lessThan( world.xz, corners.xy ) ) || any( greaterThan( world.xz, corners.zw ) ) ) return 0.0;
    return step( s.z - 0.0004, textureLod( sunShadow, s.xy, 0.0 ).r );
  }
  void main() {
    float depth = depthAt( at );
    vec3 p = placeAt( at, depth );
    float noise = grain( gl_FragCoord.xy );
    float open = depth < 1.0 ? openness( p, at, noise * 6.2831853 ) : 1.0;
    vec3 light = vec3( 0.0 );
    if ( airLight > 0.0 ) {
      vec3 along = ( toWorld * vec4( p, 1.0 ) ).xyz - eye;
      float far = min( 30.0, length( along ) );
      along = normalize( along );
      float stride = far / ${shaftSteps}.0;
      float toward = dot( along, sunWay );
      // Dust sends most of the light on, so the shafts are brightest looking toward the windows.
      float phase = 0.10 + 0.32 * pow( 1.0 - 0.62 * toward, - 1.5 ) * 0.4;
      float shafts = 0.0, glow = 0.0;
      for ( int i = 0; i < ${shaftSteps}; i ++ ) {
        vec3 world = eye + along * ( float( i ) + noise ) * stride;
        vec3 drift = world * 0.9 + vec3( seconds * 0.09, - seconds * 0.04, seconds * 0.06 );
        float dust = 0.75 + 0.3 * sin( drift.x * 1.7 + 2.0 * sin( drift.z * 1.1 + drift.y ) ) * sin( drift.y * 2.3 + 1.3 * sin( drift.x * 0.9 ) );
        shafts += inSun( world ) * dust;
        vec3 fromFirst = world - firstLamp;
        vec2 lamp = mod( fromFirst.xz + vec2( 3.67, 3.37 ), vec2( 7.34, 6.74 ) ) - vec2( 3.67, 3.37 );
        glow += 1.0 / ( 0.12 + dot( lamp, lamp ) + fromFirst.y * fromFirst.y * 0.6 );
      }
      light = ( sunColour * shafts * phase * 0.022 + vec3( 1.0, 0.86, 0.66 ) * lampStrength * glow * 0.0022 ) * stride * airLight;
    }
    gl_FragColor = vec4( light, open );
  }`;

/** Smooths out the grain, but not over the edge of a thing. */
const smooth = /* glsl */ `
  uniform sampler2D picture;
  uniform vec2 way;
  void main() {
    float away = awayAt( at );
    vec4 sum = vec4( 0.0 );
    float total = 0.0;
    for ( int i = -3; i <= 3; i ++ ) {
      vec2 there = at + way * float( i );
      float weight = exp( - float( i * i ) * 0.13 ) * max( 0.0, 1.0 - abs( awayAt( there ) - away ) / ( 0.06 * away + 0.02 ) );
      sum += weight * textureLod( picture, there, 0.0 );
      total += weight;
    }
    gl_FragColor = sum / max( total, 1e-4 );
  }`;

const putTogether = /* glsl */ `
  uniform sampler2D picture, shade;
  uniform vec3 flashPlace, flashColour;
  void main() {
    vec3 colour = min( textureLod( picture, at, 0.0 ).rgb, vec3( 40.0 ) );
    float depth = depthAt( at ), away = - placeAt( at, depth ).z;
    // Of the four small points around it, those at the same distance count.
    vec4 near = vec4( 0.0 );
    float total = 0.0;
    for ( int i = 0; i < 4; i ++ ) {
      vec2 there = at + ( vec2( i & 1, i >> 1 ) - 0.5 ) * pixel * 2.0;
      float weight = 0.0005 + max( 0.0, 1.0 - abs( awayAt( there ) - away ) / ( 0.05 * away ) );
      near += weight * textureLod( shade, there, 0.0 );
      total += weight;
    }
    near /= total;
    // Shade between things takes on some of their colour.
    vec3 open = mix( pow( vec3( near.a ), vec3( 1.0 ) + 0.45 * ( 1.0 - clamp( colour, 0.0, 1.0 ) ) ), vec3( 1.0 ), smoothstep( 1.5, 5.0, max( colour.r, max( colour.g, colour.b ) ) ) );
    colour = colour * open + near.rgb;
    // The flash of an explosion lights the dust between the eye and what is behind it.
    vec3 along = placeAt( at, depth );
    float far = min( 40.0, length( along ) );
    along = normalize( along );
    float nearest = dot( flashPlace, along ), aside = max( 0.35, length( flashPlace - along * nearest ) );
    colour += flashColour * 0.0035 * ( atan( ( far - nearest ) / aside ) + atan( nearest / aside ) ) / aside;
    gl_FragColor = vec4( colour, 1.0 );
  }`;

const finish = /* glsl */ `
  uniform sampler2D picture;
  uniform mat4 toWorld, before;
  uniform float running, seconds, bloom;
  /** Khronos PBR Neutral: keeps colours as they are and only rolls off what is too bright. */
  vec3 toneMapped( vec3 colour ) {
    float least = min( colour.r, min( colour.g, colour.b ) );
    colour -= least < 0.08 ? least - 6.25 * least * least : 0.04;
    float peak = max( colour.r, max( colour.g, colour.b ) );
    if ( peak < 0.76 ) return colour;
    float rolled = 1.0 - 0.0576 / ( peak + 0.24 - 0.76 );
    colour *= rolled / peak;
    return mix( colour, vec3( rolled ), 1.0 - 1.0 / ( 0.15 * ( peak - rolled ) + 1.0 ) );
  }
  void main() {
    float depth = depthAt( at );
    vec3 p = placeAt( at, depth );
    vec3 colour = textureLod( picture, at, 0.0 ).rgb;
    float noise = grain( gl_FragCoord.xy );
    // The gun in the hand moves along with the eye.
    if ( running > 0.01 && - p.z > 0.9 ) {
      vec4 was = before * toWorld * vec4( p, 1.0 );
      vec2 way = ( at - ( was.xy / was.w * 0.5 + 0.5 ) ) * running;
      way *= min( 1.0, 0.045 / max( length( way ), 1e-5 ) );
      float total = 1.0;
      for ( int i = 0; i < 8; i ++ ) {
        vec2 there = at + way * ( ( float( i ) + noise ) / 8.0 - 0.5 );
        if ( awayAt( there ) < 0.9 ) continue;
        colour += textureLod( picture, there, 0.0 ).rgb;
        total += 1.0;
      }
      colour /= total;
    }
    if ( bloom > 0.0 ) {
      vec3 around = vec3( 0.0 );
      for ( int i = 2; i < 7; i ++ ) {
        vec2 wide = pixel * exp2( float( i ) ) * 0.75;
        for ( int k = 0; k < 4; k ++ ) around += textureLod( picture, at + wide * ( vec2( k & 1, k >> 1 ) * 2.0 - 1.0 ), float( i ) ).rgb * 0.05;
      }
      colour = mix( colour, around, bloom );
    }
    vec2 fromMiddle = at - 0.5;
    colour *= 1.0 - 0.62 * dot( fromMiddle, fromMiddle );
    colour = toneMapped( colour * 1.02 );
    // The grade: cool in the shade, warm in the light, with a little more contrast and colour.
    float light = dot( colour, vec3( 0.2126, 0.7152, 0.0722 ) );
    colour = max( vec3( 0.0 ), mix( vec3( light ), colour, 1.03 ) );
    colour *= mix( vec3( 0.90, 1.0, 1.10 ), vec3( 1.035, 1.0, 0.95 ), smoothstep( 0.02, 0.45, light ) );
    colour = pow( clamp( colour, 0.0, 1.0 ), vec3( 1.0 / 2.2 ) );
    colour = mix( colour, colour * colour * ( 3.0 - 2.0 * colour ), 0.28 );
    colour += ( fract( sin( dot( gl_FragCoord.xy + fract( seconds ) * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * 0.022;
    gl_FragColor = vec4( colour, 1.0 );
  }`;

/** Draws the game: the scene in full brightness first, then shade, light in the air, blur while running and the colours of a film. */
export class GamePicture {
  private scenePicture: THREE.WebGLRenderTarget;
  private lit: THREE.WebGLRenderTarget;
  private small = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private shared = { depths: { value: null as THREE.Texture | null }, toEye: { value: new THREE.Matrix4() }, toWorld: { value: new THREE.Matrix4() }, pixel: { value: new THREE.Vector2() }, seconds: { value: 0 } };
  private shade: FullScreenQuad;
  private smooth = pass({ ...this.shared, picture: { value: null }, way: { value: new THREE.Vector2() } }, smooth);
  private together = pass({ ...this.shared, picture: { value: null }, shade: { value: this.small[0].texture }, flashPlace: { value: new THREE.Vector3() }, flashColour: { value: new THREE.Color() } }, putTogether);
  private finish = pass({ ...this.shared, picture: { value: null }, before: { value: new THREE.Matrix4() }, running: { value: 0 }, bloom: { value: usesTouch ? 0 : 0.1 } }, finish);
  /** How many points it draws, as a share of what the screen has. */
  private scale = 1;
  private pace = 1 / 60;
  private untilScale = 4;
  /** How it was before it last drew fewer points. */
  private slower: { pace: number; scale: number } | null = null;
  private isSettled = false;

  constructor(private renderer: THREE.WebGLRenderer, private light: GameLight, lamps: { firstLamp: THREE.IUniform; lampStrength: THREE.IUniform }) {
    const type = THREE.HalfFloatType;
    this.scenePicture = new THREE.WebGLRenderTarget(1, 1, { type, samples: usesTouch ? 2 : 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.lit = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, generateMipmaps: !usesTouch, minFilter: usesTouch ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter });
    this.shared.depths.value = this.scenePicture.depthTexture;
    this.shade = pass({
      ...this.shared, ...lamps, sunShadow: { value: null }, toSun: { value: new THREE.Matrix4() }, sunColour: { value: new THREE.Color() }, sunWay: { value: new THREE.Vector3() }, corners: { value: new THREE.Vector4() },
      eye: { value: new THREE.Vector3() }, airLight: { value: 1 }, tall: { value: 1 },
    }, shadeAndAir);
  }

  resize() {
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(this.scale).floor();
    this.scenePicture.setSize(x, y);
    this.lit.setSize(x, y);
    for (const target of this.small) target.setSize(Math.ceil(x / 2), Math.ceil(y / 2));
    this.shared.pixel.value.set(1 / x, 1 / y);
  }

  /** `running` is the share of full speed that the player moves at. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, seconds: number, running: number) {
    const { renderer, shared, light } = this;
    this.keepPace(seconds);
    renderer.setRenderTarget(this.scenePicture);
    renderer.render(scene, camera);
    shared.seconds.value = (shared.seconds.value + seconds) % 1000;
    shared.toEye.value.copy(camera.projectionMatrixInverse);
    shared.toWorld.value.copy(camera.matrixWorld);
    this.drawShade(camera);
    const { flash } = light;
    this.set(this.together, { picture: this.scenePicture.texture });
    this.uniform(this.together, 'flashPlace').copy(flash.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse));
    this.uniform(this.together, 'flashColour').copy(flash.color).multiplyScalar(flash.intensity);
    this.drawTo(this.lit, this.together);
    // The blur is as long as the way in a sixtieth of a second, however fast the pictures come.
    this.set(this.finish, { picture: this.lit.texture, running: running * Math.min(1.5, 1 / 60 / Math.max(seconds, 0.004)) * 1.6 });
    this.drawTo(null, this.finish);
    this.uniform(this.finish, 'before').multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  private drawShade(camera: THREE.PerspectiveCamera) {
    const { sun, isOutdoors } = this.light;
    this.set(this.shade, { sunShadow: sun.shadow.map?.depthTexture ?? null, airLight: sun.shadow.map && !isOutdoors ? 1 : 0, tall: camera.projectionMatrix.elements[5] / 2 });
    this.uniform(this.shade, 'toSun').copy(sun.shadow.matrix);
    this.uniform(this.shade, 'sunColour').copy(sun.color).multiplyScalar(sun.intensity);
    this.uniform(this.shade, 'sunWay').copy(sun.position).sub(sun.target.position).normalize();
    this.uniform(this.shade, 'corners').copy(this.light.storeCorners);
    camera.getWorldPosition(this.uniform(this.shade, 'eye'));
    const { x, y } = this.shared.pixel.value;
    this.drawTo(this.small[0], this.shade);
    for (const [from, to, across, up] of [[0, 1, 2 * x, 0], [1, 0, 0, 2 * y]]) {
      this.set(this.smooth, { picture: this.small[from].texture });
      this.uniform(this.smooth, 'way').set(across, up);
      this.drawTo(this.small[to], this.smooth);
    }
  }

  private uniform(quad: FullScreenQuad, name: string) { return (quad.material as THREE.ShaderMaterial).uniforms[name].value; }
  private set(quad: FullScreenQuad, values: Record<string, unknown>) { for (const [name, value] of Object.entries(values)) (quad.material as THREE.ShaderMaterial).uniforms[name].value = value; }
  private drawTo(target: THREE.WebGLRenderTarget | null, quad: FullScreenQuad) {
    this.renderer.setRenderTarget(target);
    quad.render(this.renderer);
  }

  /** Draws fewer points when the pictures come too slowly, and goes back when that has not helped: some screens show 30 a second at most. */
  private keepPace(seconds: number) {
    if (seconds > 0) this.pace += (Math.min(seconds, 0.1) - this.pace) * 0.05;
    if (this.isSettled || (this.untilScale -= seconds) > 0) return;
    this.untilScale = 2;
    if (this.slower && this.pace > this.slower.pace * 0.93) {
      this.isSettled = true;
      this.scale = this.slower.scale;
    } else if (this.pace < 1 / slowest || this.scale <= 0.5) return;
    else {
      this.slower = { pace: this.pace, scale: this.scale };
      this.scale *= 0.8;
    }
    this.resize();
  }

  dispose() {
    for (const target of [this.scenePicture, this.lit, ...this.small]) target.dispose();
    for (const quad of [this.shade, this.smooth, this.together, this.finish]) {
      (quad.material as THREE.Material).dispose();
      quad.dispose();
    }
  }
}
