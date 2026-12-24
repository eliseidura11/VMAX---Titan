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
static inline float msk(float d,float w){return 1-ss(-w,w,d);}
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
 float fo=cap(q,EL,wr,.062f,.0375f);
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
 {float m=smax(fabsf(p.x+.392f+.10f*(z-.10f))-.021f,fabsf(z-.143f)-.040f,.006f);if(p.y>.72f)d-=.0050f*msk(m,.0022f);}
 if(z<.21f&&p.x<-.15f){d-=.0042f*msk(fabsf(p.y-.335f)-.0185f,.0020f);if(p.x>-.32f&&p.y>.335f)d-=.0034f*msk(z-.0135f,.0018f);}
 {V kn=sub(q,KN);float e=dot(kn,nrm(sub(AN,HIP)));V up2=v(kn.x*.2f,kn.y,kn.z);if(kn.y>-.01f&&fabsf(e)<.12f)d-=.0036f*msk(smax(fabsf(e)-.078f,fabsf(kn.z)-.050f,.02f),.0025f);(void)up2;}
 // mansete
 float e=dot(sub(q,wr),nrm(sub(wr,EL)));d=smax(d,(len(sub(q,wr))<.09f?e-.012f:-1),.004f);
 V sdv=nrm(sub(AN,KN));e=dot(sub(q,AN),sdv);d=smax(d,(len(sub(q,AN))<.1f?e+.01f:-1),.004f);
 return d;}
static V hp(float ang,float r,float u){ang*=.0174533f;return add(HD,add(add(mul(AX,sinf(ang)*r),mul(SD,cosf(ang)*r)),mul(UPW,u)));}
static float hand(V p){V q=v(p.x,p.y,fabsf(p.z));V dir=nrm(sub(EL,HD));V W=add(HD,add(mul(dir,.086f),mul(UPW,-.002f)));
 static const float U[4]={.0335f,.0118f,-.0102f,-.0312f},A[4]={1.0f,1.03f,1.0f,.93f},R[4]={.0112f,.0117f,.0112f,.0101f};float d=1;
 for(int i=0;i<4;i++){float r=R[i],u=U[i],k=A[i];V m=hp(38,.0455f,u*1.02f),p1=hp(98*k,.0415f,u*.99f),p2=hp(152*k,.0355f,u*.97f),t=hp(203*k,.0310f,u*.95f);
  float f=cap(q,m,p1,r*1.09f,r);f=smin(f,cap(q,p1,p2,r*1.0f,r*.93f),.0045f);f=smin(f,cap(q,p2,t,r*.93f,r*.84f),.004f);
  f=smin(f,ell(q,hp(98*k,.0445f,u),v(r*.80f,r*.86f,r*.80f)),.004f);                             // articulatia
  d=(i==0)?f:smin(d,f,.0022f);
  V w0=add(W,mul(UPW,u*.52f));d=smin(d,cap(q,m,w0,r*1.12f,.0150f),.010f);                          // metacarpienele
  d=smin(d,ell(q,hp(33,.0525f,u*1.02f),v(.0098f,.0085f,.0098f)),.003f);}                            // protectia de pe incheieturi
 V c0=add(HD,add(add(mul(AX,-.040f),mul(SD,.020f)),mul(UPW,.006f))),c1=add(HD,add(add(mul(AX,-.036f),mul(SD,-.003f)),mul(UPW,.032f))),c2=add(HD,add(add(mul(AX,-.029f),mul(SD,-.018f)),mul(UPW,.052f))),c3=add(HD,add(add(mul(AX,-.013f),mul(SD,-.0265f)),mul(UPW,.060f)));
 float th=cap(q,W,c0,.0165f,.0175f);th=smin(th,cap(q,c0,c1,.0170f,.0137f),.008f);th=smin(th,cap(q,c1,c2,.0132f,.0118f),.004f);th=smin(th,cap(q,c2,c3,.0118f,.0102f),.003f);d=smin(d,th,.009f);
 // mansonul: elastic la incheietura, banda cu scai, apoi manseta peste maneca
 V k0=add(W,mul(dir,-.006f)),k1=add(W,mul(dir,.060f));float t=dot(sub(q,W),dir);float cu=cap(q,k0,k1,.0290f,.0425f);cu=fmaxf(cu,t-.056f);
 cu-=.0022f*msk(fabsf(t-.016f)-.0085f,.0012f);cu+=.0011f*expf(-powf((t-.001f)/.002f,2));cu-=.0012f*msk(fabsf(t-.0535f)-.0022f,.0010f);
 d=smin(d,cu,.010f);d-=.0007f*noise(q.x*130,q.y*130,q.z*130)+.0009f*noise(q.x*48,q.y*48,q.z*48);return d;}
// ---- volanul, in sistemul lui (x = spre fata, y = sus, z = dreapta)
static float rbox(float z,float y,float w,float h,float r){float a=fabsf(z)-w+r,b=fabsf(y)-h+r;return sqrtf(fmaxf(a,0)*fmaxf(a,0)+fmaxf(b,0)*fmaxf(b,0))+fminf(fmaxf(a,b),0)-r;}
static float grip(V p){float z=fabsf(p.z),y=p.y;float s=rbox(z,y+.001f,.152f,.093f,.040f);float side=ss(.105f,.142f,z);
 float r=.0118f+.0064f*side+.0022f*side*expf(-powf((y-.052f)/.022f,2))+.0016f*side*expf(-powf((y+.058f)/.02f,2));
 float an=atan2f(p.x,-s);r+=.0011f*side*cosf(y*6.2832f/.0218f+1.2f)*ss(.2f,.9f,cosf(an-1.2f));       // santuri pentru degete
 float d=sqrtf(s*s*(side>.5f?1.08f:1)+p.x*p.x*.86f)-r;
 d+=.0011f*expf(-powf(sinf(an*.5f+.78f)*r*2/.0011f,2));                                             // cusatura
 d=smin(d,ell(v(p.x,y,z),v(-.006f,.074f,.121f),v(.013f,.010f,.017f)),.010f);return d-.0003f*noise(p.x*300,p.y*300,p.z*300);}
static float tri(float px,float py,const float*t,int n){float d=1e9f;int in=0;for(int i=0,j=n-1;i<n;j=i++){float ax=t[i*2],ay=t[i*2+1],bx=t[j*2],by=t[j*2+1];float ex=bx-ax,ey=by-ay,wx=px-ax,wy=py-ay;float h=cl((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1);float qx=wx-ex*h,qy=wy-ey*h;d=fminf(d,qx*qx+qy*qy);if(((ay>py)!=(by>py))&&(px<(bx-ax)*(py-ay)/(by-ay)+ax))in^=1;}d=sqrtf(d);return in?-d:d;}
static float plate(V p){float z=fabsf(p.z),y=p.y;float s=rbox(z,y+.001f,.150f,.091f,.040f);
 static const float a[]={0,.078f,.092f,.078f,.030f,.037f,0,.037f,-.030f,.037f,-.092f,.078f},b[]={0,-.078f,.088f,-.078f,.030f,-.039f,0,-.039f,-.030f,-.039f,-.088f,-.078f},c[]={.132f,.058f,.134f,-.058f,.054f,-.020f,.054f,.018f};
 float w=fminf(fminf(tri(z,y,a,6),tri(z,y,b,6)),tri(z,y,c,4));s=smax(s,-(w-.005f),.006f);
 float d=smax(s,fabsf(p.x)-.0034f,.0024f);
 float hub=smax(sqrtf(y*y+z*z)-.030f,fabsf(p.x-.004f)-.0095f,.003f);d=smin(d,hub,.005f);
 for(int i=0;i<3;i++){float an=.5236f+i*1.0472f;(void)an;}
 float bx=smax(rbox(z,y-.0f,.0f,.0f,.0f),0,.001f);(void)bx;
 float box=smax(rbox(p.z,y-.004f,.041f,.0235f,.006f),fabsf(p.x+.013f)-.0085f,.003f);d=smin(d,box,.003f);                    // afisajul
 float win=smax(rbox(p.z,y-.004f,.0355f,.0180f,.003f),fabsf(p.x+.0225f)-.0022f,.0006f);d=smax(d,-win,.0008f);
 return d;}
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
static float part(int k,V p){switch(k){case 0:return suit(p);case 1:return hand(p);case 2:return boot(p);case 3:return helmet(p);case 4:return visor(p);case 5:return grip(p);case 6:return plate(p);}return 1;}
static float all(V p){float d=1;for(int k=0;k<5;k++)d=fminf(d,part(k,p));return d;}
int main(int c,char**a){ // pozitia manii: volanul RSX2
 V sp=v(atof(getenv("SX")),atof(getenv("SY")),0);float ta=atof(getenv("ST"));AX=v(cosf(ta),-sinf(ta),0);UPW=v(sinf(ta),cosf(ta),0);SD=v(0,0,1);HD=add(sp,mul(SD,.152f));
 int k=atoi(a[2]);
 if(a[1][0]=='g'){float x0=atof(a[3]),y0=atof(a[4]),z0=atof(a[5]),h=atof(a[9]);int nx=atoi(a[6]),ny=atoi(a[7]),nz=atoi(a[8]);float*o=malloc(4L*nx*ny*nz);
  #pragma omp parallel for
  for(int i=0;i<nx;i++)for(int j=0;j<ny;j++)for(int l=0;l<nz;l++)o[((long)i*ny+j)*nz+l]=part(k,v(x0+i*h,y0+j*h,z0+l*h));
  FILE*f=fopen(a[10],"wb");fwrite(o,4,(long)nx*ny*nz,f);fclose(f);}
 else{FILE*f=fopen(a[3],"rb");fseek(f,0,2);long n=ftell(f)/12;rewind(f);V*p=malloc(n*12);fread(p,12,n,f);fclose(f);float*o=malloc(n*16);float e=k==1||k>4?.0006f:.0012f;
  #pragma omp parallel for
  for(long i=0;i<n;i++){V q=p[i];V g=nrm(v(part(k,v(q.x+e,q.y,q.z))-part(k,v(q.x-e,q.y,q.z)),part(k,v(q.x,q.y+e,q.z))-part(k,v(q.x,q.y-e,q.z)),part(k,v(q.x,q.y,q.z+e))-part(k,v(q.x,q.y,q.z-e))));
   float oc=0,w=1;for(int s=1;s<=6;s++){float h=.006f*s*s*.55f+.003f;oc+=w*fmaxf(0,h-(k>4?fminf(grip(add(q,mul(g,h))),plate(add(q,mul(g,h)))):all(add(q,mul(g,h)))))/h;w*=.82f;}
   o[i*4]=g.x;o[i*4+1]=g.y;o[i*4+2]=g.z;o[i*4+3]=cl(1-oc*.30f,.12f,1);}
  f=fopen(a[4],"wb");fwrite(o,16,n,f);fclose(f);}
 return 0;}
