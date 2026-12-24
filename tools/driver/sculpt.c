// pilot sculptat cu campuri de distanta. mod: grid part x0 y0 z0 nx ny nz h out  |  query part in out (puncte -> normala + ao + sdf)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V;
static inline V v(float x,float y,float z){V a={x,y,z};return a;}
static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);} static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline float len(V a){return sqrtf(dot(a,a));} static inline V nrm(V a){return mul(a,1/(len(a)+1e-9f));}
static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline float smin(float a,float b,float k){float h=fmaxf(k-fabsf(a-b),0)/k;return fminf(a,b)-h*h*k*.25f;} static inline float smax(float a,float b,float k){return -smin(-a,-b,k);}
static float hash(int x,int y,int z){unsigned n=x*374761393u+y*668265263u+z*2147483647u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffff)/32767.5f-1;}
static float noise(float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);float f=x-i,g=y-j,h=z-k;f=f*f*(3-2*f);g=g*g*(3-2*g);h=h*h*(3-2*h);
 #define L(a,b,t) ((a)+((b)-(a))*(t))
 return L(L(L(hash(i,j,k),hash(i+1,j,k),f),L(hash(i,j+1,k),hash(i+1,j+1,k),f),g),L(L(hash(i,j,k+1),hash(i+1,j,k+1),f),L(hash(i,j+1,k+1),hash(i+1,j+1,k+1),f),g),h);}
static float cap(V p,V a,V b,float r0,float r1){V pa=sub(p,a),ba=sub(b,a);float t=cl(dot(pa,ba)/dot(ba,ba),0,1);return len(sub(pa,mul(ba,t)))-(r0+(r1-r0)*t);}
static float ell(V p,V c,V r){V q=sub(p,c);float k0=len(v(q.x/r.x,q.y/r.y,q.z/r.z)),k1=len(v(q.x/(r.x*r.x),q.y/(r.y*r.y),q.z/(r.z*r.z)));return k0*(k0-1)/(k1+1e-9f);}
// cute: dese in lungul membrului, intinse in jurul lui
static float folds(V p,V a,V b,float fl,float fr,float seed){V d=nrm(sub(b,a));V q=sub(p,a);float t=dot(q,d);V r=sub(q,mul(d,t));float w=noise(p.x*9+seed,p.y*9,p.z*9)*.6f;
 float n=noise(t*fl+w*1.6f+seed,r.x*fr+seed*3,(r.y+r.z)*fr+w);float m=noise(t*fl*1.9f-w*2,r.x*fr*1.6f+seed,(r.y-r.z)*fr*1.6f);return (1-2.2f*fabsf(n))*.7f+(1-2.2f*fabsf(m))*.3f;}
static float gs(V p,V c,float s){V q=sub(p,c);return expf(-dot(q,q)/(s*s));}
// ---- scheletul
#define SH v(-.385f,.725f,.19f)
#define EL v(-.215f,.545f,.30f)
static V HD,AX,UPW,SD; // mana pe volan, axa coloanei, "sus" in planul volanului, lateral
#define HIP v(-.31f,.21f,.095f)
#define KN v(.13f,.43f,.165f)
#define AN v(.475f,.185f,.115f)
static float suit(V p){
 float z=fabsf(p.z);V q=v(p.x,p.y,z);float sd=p.z<0?17:0;
 float to=cap(q,v(-.33f,.235f,0),v(-.33f,.235f,.075f),.128f,.122f);
 to=smin(to,cap(q,v(-.365f,.42f,0),v(-.365f,.42f,.06f),.122f,.118f),.09f);
 to=smin(to,cap(q,v(-.375f,.60f,0),v(-.38f,.62f,.085f),.118f,.108f),.09f);
 to=smin(to,cap(q,v(-.395f,.755f,.0f),v(-.388f,.735f,.165f),.072f,.066f),.09f);       // umerii
 to=smin(to,ell(q,v(-.445f,.66f,.085f),v(.055f,.095f,.065f)),.05f);                       // omoplatii
 to=smin(to,cap(q,v(-.392f,.835f,0),v(-.388f,.765f,.12f),.070f,.052f),.05f);
 float up=cap(q,SH,EL,.074f,.063f);
 V wr=add(HD,mul(nrm(sub(EL,HD)),.075f));
 float fo=cap(q,EL,wr,.062f,.046f);
 float arm=smin(up,fo,.03f);
 float th=cap(q,HIP,KN,.100f,.081f),shn=cap(q,KN,AN,.079f,.057f);float leg=smin(th,shn,.035f);
 // cutele
 float fa=folds(q,SH,EL,25,9,3+sd),ff=folds(q,EL,wr,29,9,7+sd),ft=folds(q,HIP,KN,18,7,11+sd),fs=folds(q,KN,AN,21,8,19+sd),fb=folds(p,v(-.33f,.2f,0),v(-.39f,.76f,0),15,5,23);
 arm-= .0092f*fa*(.35f+gs(q,EL,.10f)+.8f*gs(q,SH,.1f))*ss(-.02f,.06f,fo)+ .0088f*ff*(.4f+1.0f*gs(q,EL,.09f)+.7f*gs(q,wr,.05f))*ss(-.02f,.04f,up);
 leg-= .0105f*ft*(.4f+gs(q,KN,.12f)+1.0f*gs(q,HIP,.16f))+.0100f*fs*(.35f+gs(q,KN,.1f)+gs(q,AN,.09f));
 to-= .0095f*fb*(.45f+1.1f*expf(-powf((p.y-.36f)/.09f,2))+.5f*gs(q,v(-.34f,.64f,.15f),.09f));
 float d=smin(to,arm,.045f);d=smin(d,leg,.06f);
 // cusatura mijloc spate + centura + guler inalt
 d+= .0022f*expf(-powf((p.y-.335f)/.012f,2))*ss(.2f,.1f,z);
 float col=cap(p,v(-.392f,.79f,0),v(-.383f,.865f,0),.084f,.078f);d=smin(d,col,.03f);
 d+=.0028f*expf(-powf((p.y-.822f)/.005f,2))*ss(.1f,.09f,len(v(p.x+.39f,0,p.z)));
 // mansete
 float e=dot(sub(q,wr),nrm(sub(wr,EL)));d=smax(d,(len(sub(q,wr))<.09f?e-.012f:-1),.004f);
 V sdv=nrm(sub(AN,KN));e=dot(sub(q,AN),sdv);d=smax(d,(len(sub(q,AN))<.1f?e+.01f:-1),.004f);
 return d;}
static float hand(V p){V q=v(p.x,p.y,fabsf(p.z));V o=sub(q,HD);float a=dot(o,AX),u=dot(o,UPW),s=dot(o,SD); // a: spre fata, u: in lungul manerului, s: spre exterior
 float d=1;
 for(int i=0;i<4;i++){float uu=u-(.030f-.0215f*i);float R=.0305f-.0015f*(i==3)-(i==0?.001f:0),rt=.0122f-.0012f*(i==3);float ang=atan2f(a,s);  // degetul infasoara manerul
  float dr=sqrtf(a*a+s*s)-R;float k=ss(-2.9f,-2.4f,ang);float t=sqrtf(dr*dr+uu*uu)-rt*(.92f+.10f*cosf(ang*3.0f)); // falange
  if(ang<-1.9f)t=fmaxf(t,.004f+(-1.9f-ang)*.02f);(void)k;d=smin(d,t,.0035f);}
 // palma si dosul mainii: in spatele manerului, spre incheietura
 V wr=add(HD,mul(nrm(sub(EL,HD)),.085f));V bk=add(HD,add(mul(AX,-.020f),add(mul(SD,.022f),mul(UPW,-.002f))));
 float pa=1;for(int i=0;i<3;i++)pa=smin(pa,cap(q,add(bk,mul(UPW,.022f-.022f*i)),add(wr,mul(UPW,.010f-.01f*i)),.0185f,.024f),.012f);
 d=smin(d,pa,.012f);
 float th=cap(q,add(HD,add(mul(AX,-.030f),mul(UPW,.018f))),add(HD,add(mul(AX,-.024f),add(mul(UPW,.050f),mul(SD,-.024f)))),.0155f,.0118f);d=smin(d,th,.008f);
 for(int i=0;i<4;i++){V kn=add(HD,add(mul(SD,.040f),add(mul(AX,-.012f),mul(UPW,.030f-.0215f*i))));d=smin(d,ell(q,kn,v(.012f,.0095f,.012f)),.004f);}  // protectii pe incheieturi
 V dir=nrm(sub(EL,HD));V c0=add(HD,mul(dir,.075f)),c1=add(HD,mul(dir,.135f));float cu=cap(q,c0,c1,.034f,.049f);cu=fmaxf(cu,dot(sub(q,c1),dir));                       // manseta manusii, peste maneca
 cu+=.003f*expf(-powf((dot(sub(q,c0),dir)-.012f)/.006f,2));d=smin(d,cu,.012f);
 d-=.0012f*noise(q.x*90,q.y*90,q.z*90);return d;}
static float boot(V p){V q=v(p.x,p.y,fabsf(p.z));V h=v(.485f,.115f,.112f),t=v(.60f,.235f,.105f);V f=nrm(sub(t,h));
 float d=cap(q,add(h,v(.0f,.012f,0)),t,.041f,.034f);d=smin(d,ell(q,v(.49f,.16f,.113f),v(.05f,.055f,.043f)),.03f);
 V up=nrm(sub(KN,AN));float sh=cap(q,AN,add(AN,mul(up,.085f)),.051f,.053f);d=smin(d,sh,.03f);d=smax(d,dot(sub(q,add(AN,mul(up,.088f))),up),.006f);
 V dn=nrm(v(f.y,-f.x,0));float sole=dot(sub(q,h),dn);d=smax(d,sole-.030f,.006f);d-=.0035f*(1-ss(.004f,.007f,fabsf(sole-.026f)));   // talpa
 float l=dot(sub(q,h),f);d-=.0016f*(1-2*fabsf(noise(l*70,q.z*20,3)))*ss(.06f,.02f,fabsf(l-.05f));return d;}
#define HC v(-.372f,.972f,0)
static float shellS(V p){V q=sub(p,HC);q.z=fabsf(q.z);
 float d=ell(q,v(-.004f,.008f,0),v(.150f,.138f,.124f));
 d=smin(d,ell(q,v(-.035f,-.030f,0),v(.118f,.112f,.114f)),.05f);
 d=smin(d,ell(q,v(.070f,-.086f,0),v(.098f,.052f,.094f)),.055f);                            // barbia
 return d;}
static float reg(V p){V q=sub(p,HC);float az=atan2f(fabsf(q.z),q.x+.03f);float yc=.012f-.012f*az*.6f,hh=.047f-.010f*ss(.6f,1.5f,az);float a=fabsf(q.y-yc)-hh,b=(az-1.38f)*.11f;float k=.02f;a+=k;b+=k;return (a>0||b>0)?(sqrtf(fmaxf(a,0)*fmaxf(a,0)+fmaxf(b,0)*fmaxf(b,0))-k):fmaxf(a,b)-k;}
static float helmet(V p){V q=sub(p,HC);float z=fabsf(q.z);float d=shellS(p),r=reg(p);
 d+=.0065f*ss(.002f,-.002f,r);d-=.0022f*expf(-powf((r-.005f)/.004f,2));                     // locas vizor + rama
 // spoiler spate, prize de aer, canale
 d=smin(d,cap(v(q.x,q.y,z),v(-.150f,.045f,0),v(-.128f,.050f,.062f),.013f,.008f),.03f);
 d=smin(d,cap(v(q.x,q.y,z),v(.078f,.116f,.034f),v(.015f,.133f,.040f),.0065f,.008f),.014f);
 d=smin(d,cap(v(q.x,q.y,z),v(-.085f,.108f,.042f),v(-.125f,.070f,.046f),.0065f,.007f),.016f);
 d=smax(d,-(cap(v(q.x,q.y,z),v(.086f,.118f,.028f),v(.081f,.119f,.042f),.0036f,.0036f)),.003f);
 d=smax(d,-(cap(v(q.x,q.y,z),v(.158f,-.092f,.0f),v(.150f,-.090f,.034f),.0065f,.004f)),.003f);           // fanta barbie
 d+=.0014f*expf(-powf((q.y+.062f+.10f*(q.x>0?0:q.x))/.0025f,2))*(r>.012f);                          // linie de imbinare
 V pv=v(q.x+.014f,q.y+.002f,z-.121f);float dk=fmaxf(sqrtf(pv.x*pv.x+pv.y*pv.y)-.0235f,fabsf(pv.z)-.0085f);d=smin(d,dk,.004f);   // suruburile vizorului
 d=smax(d,-(q.y+.128f),.010f);
 V in=v(q.x+.012f,q.y+.10f,q.z);d=smax(d,-(ell(in,v(0,0,0),v(.105f,.075f,.088f))),.006f);
 return d;}
static float visor(V p){V q=sub(p,HC);(void)q;float d=shellS(p)-.0012f,r=reg(p)+.0015f;d=smax(d,r,.003f);return fmaxf(d,-(shellS(p)+.012f));}
static float part(int k,V p){switch(k){case 0:return suit(p);case 1:return hand(p);case 2:return boot(p);case 3:return helmet(p);case 4:return visor(p);}return 1;}
static float all(V p){float d=1;for(int k=0;k<5;k++)d=fminf(d,part(k,p));return d;}
int main(int c,char**a){ // pozitia manii: volanul RSX2
 V sp=v(atof(getenv("SX")),atof(getenv("SY")),0);float ta=atof(getenv("ST"));AX=v(cosf(ta),-sinf(ta),0);UPW=v(sinf(ta),cosf(ta),0);SD=v(0,0,1);HD=add(sp,mul(SD,.152f));
 int k=atoi(a[2]);
 if(a[1][0]=='g'){float x0=atof(a[3]),y0=atof(a[4]),z0=atof(a[5]),h=atof(a[9]);int nx=atoi(a[6]),ny=atoi(a[7]),nz=atoi(a[8]);float*o=malloc(4L*nx*ny*nz);
  #pragma omp parallel for
  for(int i=0;i<nx;i++)for(int j=0;j<ny;j++)for(int l=0;l<nz;l++)o[((long)i*ny+j)*nz+l]=part(k,v(x0+i*h,y0+j*h,z0+l*h));
  FILE*f=fopen(a[10],"wb");fwrite(o,4,(long)nx*ny*nz,f);fclose(f);}
 else{FILE*f=fopen(a[3],"rb");fseek(f,0,2);long n=ftell(f)/12;rewind(f);V*p=malloc(n*12);fread(p,12,n,f);fclose(f);float*o=malloc(n*16);float e=.0012f;
  #pragma omp parallel for
  for(long i=0;i<n;i++){V q=p[i];V g=nrm(v(part(k,v(q.x+e,q.y,q.z))-part(k,v(q.x-e,q.y,q.z)),part(k,v(q.x,q.y+e,q.z))-part(k,v(q.x,q.y-e,q.z)),part(k,v(q.x,q.y,q.z+e))-part(k,v(q.x,q.y,q.z-e))));
   float oc=0,w=1;for(int s=1;s<=6;s++){float h=.006f*s*s*.55f+.003f;oc+=w*fmaxf(0,h-all(add(q,mul(g,h))))/h;w*=.82f;}
   o[i*4]=g.x;o[i*4+1]=g.y;o[i*4+2]=g.z;o[i*4+3]=cl(1-oc*.30f,.12f,1);}
  f=fopen(a[4],"wb");fwrite(o,16,n,f);fclose(f);}
 return 0;}
