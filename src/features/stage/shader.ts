import { CAMERA, FILM, FLAME, WINDOW } from "./light.generated";

/**
 * A conta de `art/lib/compose.py` em GLSL: camadas de luz entram, fotografia revelada sai. Os números vêm do arquivo
 * gerado. Mudou lá, muda aqui na mesma linha: `python3 art/export.py --references` grava os quadros para comparar ponto a ponto.
 *
 * "Lado" 0 é a cena que está na mesa e "lado" 1 é a que está chegando. Fora de uma troca, só o 0 é calculado.
 */

export const MAX_CELLS = 3;
/** Lado, em cm, do pedaço de mesa que a textura de folhas cobre. */
export const LEAF_SPAN = 64;
export const NOISE_SIZE = 128;
/** Lado da grade de sorteios que ondula o vidro da janela. */
export const GLASS_SIZE = 256;

const float = (value: number) => (Number.isInteger(value) ? `${value}.` : `${value}`);
const vec = (values: readonly number[]) => `vec${values.length}(${values.map(float).join(",")})`;

const HEADER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 q; out vec4 color;
float sm(float a,float b,float v){ float t=clamp((v-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
`;

export const VERTEX = `#version 300 es
in vec2 corner; out vec2 q; void main(){ q=corner*.5+.5; gl_Position=vec4(corner,0.,1.); }`;

/** Sombra dos galhos, um canal por lado. Fica pronta em textura: calculada por ponto da tela, custa metade do quadro. */
export const LEAVES = `${HEADER}
uniform vec4 uRay[2]; uniform vec2 uPull;
uniform vec4 uLeafPlace[${WINDOW.leaves}]; uniform vec4 uLeafShape[${WINDOW.leaves}];
float leaves(vec2 p,vec2 sun,float pull){
  p+=vec2(2.5*sun.x,1.5-2.*sun.y);
  p+=((p.x-14.)*sun.x+(p.y-12.)*sun.y)*pull*sun;
  float open=1.;
  for(int i=0;i<${WINDOW.leaves};i++){
    vec4 at=uLeafPlace[i],leaf=uLeafShape[i]; vec2 d=p-at.xy;
    float u=dot(d,at.zw)*leaf.x,v=d.y*at.z-d.x*at.w;
    open*=sm(-leaf.z,leaf.z,abs(v)-leaf.y*(1.-u*u));
  }
  return open;
}
void main(){ vec2 p=(q-.5)*${float(LEAF_SPAN)};
  color=vec4(leaves(p,uRay[0].xy,uPull.x),leaves(p,uRay[1].xy,uPull.y),0.,1.); }`;

/** Copia uma textura, inteira ou em um retângulo com borda macia. Serve à versão pequena e às células. */
export const COPY = `${HEADER}
uniform sampler2D tFrom; uniform vec4 uRect; uniform vec2 uFeather; uniform float uAmount; uniform vec2 uTap;
void main(){ vec2 at=uRect.xy+q*uRect.zw,edge=min(q,1.-q)/uFeather;
  vec3 mean=(texture(tFrom,at+uTap).rgb+texture(tFrom,at-uTap).rgb+texture(tFrom,at+uTap*vec2(1.,-1.)).rgb+texture(tFrom,at-uTap*vec2(1.,-1.)).rgb)*.25;
  color=vec4(mean,uAmount*sm(0.,1.,min(edge.x,edge.y))); }`;

const fade = (range: readonly [number, number], value: string) => `sm(${float(range[0])},${float(range[1])},${value})`;

/**
 * - `uRay`: cosseno e seno do azimute, cm de sombra por cm de altura, meia largura do pilar
 * - `uEdge`: borda inclinada da sombra do texto, com normal, distância e quanto ela avançou sobre a luz
 * - `uText`: lado reto do texto que olha para os objetos, onde o teto acaba
 * - `uPane`: direção da parede, altura do vidro, quanto as folhas tapam
 * - `uPool`, `uHalo`: clarão do abajur, com centro e onde o miolo se apaga (zero quando é sol), e onde ele acaba
 * - `uVeil`, `uLift`: o que sobra da janela e o que sobe do céu atrás do texto
 * - `uFade`, `uAnchor`, `uLintel`: largura da passagem entre sombra e luz, ponto em que a grade gira, altura da verga
 *
 * `shadeOf` devolve a luz aberta (0 atrás do texto, 1 nos objetos) e onde vale o teto.
 */
const WINDOW_LIGHT = `
uniform vec4 uRay[2],uEdge[2],uPane[2],uPool[2]; uniform vec3 uText; uniform vec2 uHalo,uVeil,uLift,uFade,uAnchor; uniform float uLintel;
float glass(vec2 p,int seed){ vec2 f=fract(p); return texture(tGlass,(p-f+f*f*(3.-2.*f)+.5)/${float(GLASS_SIZE)})[seed]; }
vec2 shadeOf(int i,vec2 p){
  float beyond=dot(p,uEdge[i].xy)-uEdge[i].z,below=uLintel-p.y-.03*p.x;
  return vec2(sm(uFade.x,uFade.y,beyond-uEdge[i].w)*sm(-.6,3.,below),max(1.-${fade(WINDOW.holdFadeCm, "dot(p,uText.xy)-uText.z")},1.-sm(.4,2.,below)));
}
float window(int i,vec2 p,float height,float lit){
  float open=uVeil[i]+(1.-uVeil[i])*lit; vec2 sun=uRay[i].xy; p-=height*uRay[i].z*${float(WINDOW.bend)}*sun;
  if(uPool[i].w>0.){ float away=length(p-uPool[i].xy);
    return (1.-sm(uHalo.x,uHalo.y,away))*(uVeil[i]+(1.-uVeil[i])*lit*(1.-sm(uPool[i].z,uPool[i].w,away))); }
  vec2 c=p-uAnchor; float tall=uPane[i].z,soft=.40+.024*length(c);
  float across=sun.x*c.y-sun.y*c.x,along=dot(uPane[i].xy,c)-${float(WINDOW.behind)}*tall;
  float pier=${float(WINDOW.paneAcrossCm / 2)}-abs(mod(across+${float(WINDOW.paneAcrossCm / 2)},${float(WINDOW.paneAcrossCm)})-${float(WINDOW.paneAcrossCm / 2)});
  float rail=abs(mod(along+tall*.5,tall)-tall*.5);
  open*=sm(-1.5*soft,1.5*soft,pier-uRay[i].w)*sm(-soft,soft,rail-${float(WINDOW.barCm / 2)});
  if(open<=0.) return 0.;
  open*=.88+.24*glass(vec2(across*.30+40.,along*.13+40.),0); open*=.94+.12*glass(vec2(across*1.1+90.,along*.45+90.),1);
  float leafy=uPane[i].w*lit;
  return leafy>0.?open*(1.-leafy*(1.-texture(tLeaves,p/${float(LEAF_SPAN)}+.5)[i])):open;
}`;

/**
 * O sol entre duas meias horas. Fundir os dois quadros mostraria duas sombras do peso, então cada um é girado em volta
 * do pé dele até a direção de agora, como em um relógio de sol. Só gira o que está perto da sombra dele, e o que gira
 * é a razão entre luz e ambiente (`carried`): a pauta e a borda do papel ficam paradas, na definição do quadro grande,
 * mesmo quando a sombra vem da folha pequena. Onde o giro sairia do papel para cima do lápis, ele não acontece.
 * `shadow` é a distância até a sombra: um corpo largo e um pegador fino. O ambiente também tem a sombra do peso, macia e
 * parada (o céu entra pelo alto da imagem); `sky` diz quanto céu sobra em cada ponto, para ela não girar junto. E o papel
 * nunca fica mais claro do que está nas duas meias horas vizinhas.
 *
 * Isto roda por ponto e por quadro enquanto o sol anda. No que não gira, luz e ambiente vêm do mesmo ponto e a razão se
 * cancela: `parked` lê metade das imagens. E longe do peso `turned` nem faz a conta.
 *
 * - `uStep`: peso da meia hora, parte que vem do quadro grande, canto da célula na folha
 * - `uStepRay`: o raio de luz daquela meia hora
 * - `uGnomon`: o peso, com x, y, raio e altura
 * - `uSheet`: tamanho da célula na folha e meia borda de segurança
 */
const WALKING = `
uniform bool uWalking; uniform vec4 uStep[2],uStepRay[2],uGnomon,uSheet;
vec3 carried(vec3 lit,vec3 under,vec3 shade){ return decode(lit)*(shade+.012)/(decode(under)+.012); }
float shadow(vec2 d,vec2 away,float spread){
  float along=dot(d,away),across=away.x*d.y-away.y*d.x,far=uGnomon.w*spread;
  return min(length(vec2(max(abs(along-.28*far)-.28*far,0.),across))-uGnomon.z,length(vec2(max(abs(along-.73*far)-.17*far,0.),across))-uGnomon.z*.45);
}
float sky(vec2 d){
  float down=-d.y/uGnomon.w,open=.6*max(down,0.)*uGnomon.w,wide=.89*uGnomon.z;
  return 1.03-(1.-sm(wide-open-.1,wide+open+.1,abs(d.x-.056*d.y+.06)))*(1.-sm(.59,1.77,down))*sm(0.,.12,down);
}
vec2 turned(int j,vec2 p){
  vec2 now=-uRay[0].xy,then=-uStepRay[j].xy,d=p-uGnomon.xy;
  float r=uGnomon.z,reach=.9*uGnomon.w*max(uRay[0].z,uStepRay[j].z)+r+1.8;
  if(dot(d,d)>=reach*reach) return p;
  float along=dot(d,now),across=now.x*d.y-now.y*d.x;
  float amount=1.-sm(.4,1.8,min(shadow(d,now,uRay[0].z),shadow(d,then,uStepRay[j].z)));
  along*=mix(1.,uStepRay[j].z/uRay[0].z,sm(r*.5,r*1.5,along));
  return mix(p,uGnomon.xy+then*along+vec2(-then.y,then.x)*across,amount);
}
vec3 smallKey(int j,vec2 at){ return texture(tExtra,uStep[j].zw+clamp(at*uSheet.xy,uSheet.zw,uSheet.xy-uSheet.zw)).rgb; }
vec3 bigKey(int j,vec2 at){ return j==0?texture(tKey0,at).rgb:texture(tKey1,at).rgb; }
vec3 keyOf(int j,vec2 at,vec3 shade){
  vec3 low=vec3(0.),high=vec3(0.);
  if(uStep[j].y<1.) low=carried(smallKey(j,at),texture(tSmall,at).rgb,shade);
  if(uStep[j].y>0.) high=carried(bigKey(j,at),texture(tAmb0,at).rgb,shade);
  return mix(low,high,uStep[j].y);
}
vec3 walkingKey(vec2 uv,vec2 p,float height,vec3 shade){
  vec3 parked[2]=vec3[2](vec3(0.),vec3(0.)),sum=vec3(0.);
  vec3 fit=uStep[0].y*uStep[1].y<1.?(shade+.012)/(decode(texture(tSmall,uv).rgb)+.012):vec3(1.);
  for(int j=0;j<2;j++) if(uStep[j].x>0.){
    vec3 low=uStep[j].y<1.?decode(smallKey(j,uv))*fit:vec3(0.);
    parked[j]=uStep[j].y>0.?mix(low,decode(bigKey(j,uv)),uStep[j].y):low;
  }
  float paper=1.-sm(1.,2.,height*${float(CAMERA.heightMaxCm)});
  for(int j=0;j<2;j++){
    vec3 key=parked[j]; vec2 from=uStep[j].x>0.&&uGnomon.z>0.?turned(j,p):p;
    if(from!=p){
      vec2 at=uv+(from-p)*vec2(1.,-1.)/uView.zw;
      float off=sm(.15,.5,abs(texture(tHeight0,at).r-height)*${float(CAMERA.heightMaxCm)})*sm(uGnomon.z,uGnomon.z*1.5,distance(p,uGnomon.xy));
      vec3 moved=keyOf(j,at,shade);
      moved=mix(moved,min(moved*sky(from-uGnomon.xy)/sky(p-uGnomon.xy),max(parked[0],parked[1])),paper);
      key=mix(moved,key,off);
    }
    sum+=uStep[j].x*key;
  }
  return sum;
}`;

/** `hold` é o teto macio debaixo do texto: a pedra escura passa inteira e o que for mais claro se curva até o limite. */
const FILM_CURVE = `
const mat3 AGX_IN=mat3(.8424790,.0423282,.0423756,.0784335,.8784686,.0784336,.0792237,.0791661,.8791429);
const mat3 AGX_OUT=inverse(AGX_IN);
const vec3 LUMA=vec3(.2126,.7152,.0722);
vec3 film(vec3 c){
  vec3 x=(clamp(log2(max(AGX_IN*c,1e-10)),-12.47393,4.026069)+12.47393)/(4.026069+12.47393),a=x*x,b=a*a;
  x=15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;
  x=pow(max(x,0.),vec3(${float(FILM.contrast)}))*${float(FILM.gain)}; float l=dot(x,LUMA);
  return clamp(AGX_OUT*(l+(x-l)*${float(FILM.saturation)}),0.,1.); }
vec3 hold(vec3 c,float held){
  const float knee=${float(WINDOW.ceiling[0])},room=${float(WINDOW.ceiling[1] - WINDOW.ceiling[0])}; float l=max(dot(c,LUMA),1e-5);
  return l>knee?c*(1.+held*((knee+room*(1.-exp((knee-l)/room)))/l-1.)):c; }`;

/**
 * - `uView`, `uCrop`, `uRows`: quadro inteiro em cm, parte dele que aparece e altura do canvas em pontos
 * - `uGlow`, `uExtraSize`: força da chama em cada lado e parte da textura avulsa que ela ocupa
 * - `uShown`: 0, só o lado 0; 1, só o lado 1
 * - `uBlade`: a lâmina de sombra, com direção, posição e meia largura; zero quando não há
 * - `uCells`, `uCellRect`, `uCellOn`: objetos que as respostas puseram na mesa
 */
export const PICTURE = `${HEADER}
uniform sampler2D tAmb0,tAmb1,tKey0,tKey1,tHeight0,tHeight1,tExtra,tSmall,tLeaves,tNoise,tGlass;
uniform vec4 uView,uCrop,uBlade; uniform vec3 uSky[2],uSun[2]; uniform vec2 uGlow,uExtraSize; uniform float uRows,uShown;
uniform int uCells; uniform vec4 uCellRect[${MAX_CELLS}]; uniform float uCellOn[${MAX_CELLS}];
vec3 decode(vec3 c){ return pow(c,vec3(${float(FILM.gamma)})); }
${WINDOW_LIGHT}${WALKING}${FILM_CURVE}
float answered(vec2 p){
  float on=0.;
  for(int i=0;i<uCells;i++){ vec2 inside=uCellRect[i].zw*.5-abs(p-uCellRect[i].xy);
    on=max(on,uCellOn[i]*sm(0.,.72,min(inside.x,inside.y))); }
  return on;
}
vec4 table(int i,vec2 uv,vec2 p,float lamp,float air){
  vec3 amb; float height;
  if(i==0){ amb=texture(tAmb0,uv).rgb; height=texture(tHeight0,uv).r; }
  else { amb=texture(tAmb1,uv).rgb; height=texture(tHeight1,uv).r; }
  float on=i==0&&uCells>0?answered(p):0.;
  if(on>0.){ amb=mix(amb,texture(tAmb1,uv).rgb,on); height=mix(height,texture(tHeight1,uv).r,on); }
  vec2 mask=shadeOf(i,p);
  vec3 shade=decode(amb),light=shade*${float(FILM.scale.amb)}*uSky[i]*(air*mix(uLift[i],1.,mask.x));
  float reach=lamp>0.?lamp*window(i,p,height*${float(CAMERA.heightMaxCm)},mask.x):0.;
  if(reach>0.){
    vec3 key;
    if(i==0&&uWalking) key=walkingKey(uv,p,height,shade);
    else { key=i==0?texture(tKey0,uv).rgb:texture(tKey1,uv).rgb; if(on>0.) key=mix(key,texture(tKey1,uv).rgb,on); key=decode(key); }
    light+=key*mix(mix(vec3(dot(uSun[i],LUMA)),uSun[i],${float(WINDOW.veilColor)}),uSun[i],mask.x)*reach;
  }
  if(uGlow[i]>0.) light+=decode(texture(tExtra,uv*uExtraSize).rgb)*${vec(FLAME.sun)}*uGlow[i];
  return vec4(light,mask.y);
}
void main(){
  vec2 uv=uCrop.xy+vec2(q.x,1.-q.y)*uCrop.zw;
  vec2 p=uView.xy+vec2(uv.x-.5,.5-uv.y)*uView.zw;
  float shown=uShown,lamp=1.,air=1.;
  if(uBlade.w>0.){
    float d=dot(p,uBlade.xy)-uBlade.z,away=abs(d)/uBlade.w;
    shown=1.-sm(-.22,.22,d/uBlade.w);
    lamp=d>0.?sm(.3,1.,away):sm(.3,1.9,away); air=mix(.34,1.,d>0.?sm(.1,1.2,away):sm(.1,2.2,away));
  }
  vec4 light=shown<1.?table(0,uv,p,lamp,air):vec4(0.);
  if(shown>0.) light=mix(light,table(1,uv,p,lamp,air),shown);
  vec3 seen=hold(film(light.rgb),light.a);
  ivec2 at=ivec2(gl_FragCoord.x,uRows-gl_FragCoord.y);
  vec4 grain=texelFetch(tNoise,at&${NOISE_SIZE - 1},0)*2.-1.;
  seen+=grain.a*(.020-.011*sm(.1,.8,dot(seen,LUMA)))+grain.rgb/255.;
  color=vec4(seen,1.);
}`;
