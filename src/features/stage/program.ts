export type UniformValue = number | readonly number[] | Float32Array;
export type Uniforms = Record<string, UniformValue>;

export class Program {
  private readonly program: WebGLProgram;
  private readonly setters = new Map<string, (value: UniformValue) => void>();

  /** Só pede a compilação. O navegador trabalha em outra linha enquanto as imagens chegam. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
    private readonly samplers: readonly string[] = [],
    private readonly firstUnit = 0,
  ) {
    this.program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) continue;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
    }
    gl.bindAttribLocation(this.program, 0, "corner");
    gl.linkProgram(this.program);
  }

  /** Pergunta sem esperar. Onde o navegador não sabe responder, diz que sim, e `finish` espera. */
  isReady(): boolean {
    const { gl, program } = this;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    return !parallel || Boolean(gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
  }

  /** Perguntar pelo resultado trava até ele existir: chame uma vez, perto do primeiro uso. */
  finish(): void {
    const { gl, program } = this;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return;
      const logs = (gl.getAttachedShaders(program) ?? []).map((shader) => gl.getShaderInfoLog(shader));
      throw new Error(`O desenho da mesa não compilou. ${logs.join("\n")}`);
    }
    const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    gl.useProgram(program);
    for (let index = 0; index < count; index += 1) {
      const info = gl.getActiveUniform(program, index);
      if (!info) continue;
      const name = info.name.replace("[0]", "");
      const place = gl.getUniformLocation(program, info.name);
      const unit = this.samplers.indexOf(name);
      if (unit >= 0) gl.uniform1i(place, this.firstUnit + unit);
      else this.setters.set(name, setterFor(gl, info.type, place));
    }
  }

  draw(values: Uniforms): void {
    this.gl.useProgram(this.program);
    for (const [name, value] of Object.entries(values)) this.setters.get(name)?.(value);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
}

function setterFor(gl: WebGL2RenderingContext, type: number, place: WebGLUniformLocation | null) {
  const list = (value: UniformValue) => (typeof value === "number" ? [value] : value);
  return (value: UniformValue) => {
    if (type === gl.FLOAT_VEC4) gl.uniform4fv(place, list(value));
    else if (type === gl.FLOAT_VEC3) gl.uniform3fv(place, list(value));
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(place, list(value));
    else if (type === gl.FLOAT) gl.uniform1fv(place, list(value));
    else gl.uniform1i(place, Number(value));
  };
}
