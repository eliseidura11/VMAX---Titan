// asfalt si beton 4K, fara cusaturi: pietris (Voronoi periodic pe mai multe marimi), bitum, uzura. iesire: float32 brut
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define N 4096
static unsigned h3(int a,int b,int c){unsigned x=a*374761393u+b*668265263u+c*2147483647u*7u+c*1274126177u;x=(x^(x>>13))*1274126177u;x^=x>>16;x*=2246822519u;return x^(x>>13);}
static float r(int a,int b,int c){return (h3(a,b,c)&0xffffff)/16777216.f;}
// strat de pietre: g celule pe latura; h = profil turtit, id = piatra
static void strat(int g,int seed,float dens,float*H,float*T){float c=(float)N/g;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){float u=x/c,v=y/c;int iu=u,iv=v;float d1=9,d2=9;int bi=0,bj=0;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){int a=(iu+i+g)%g,b=(iv+j+g)%g;float px=iu+i+.12f+.76f*r(a,b,seed),py=iv+j+.12f+.76f*r(a,b,seed+1),dx=u-px,dy=v-py;
      float an=r(a,b,seed+2)*6.283f,ca=cosf(an),sa=sinf(an),e=1+.55f*r(a,b,seed+3),qx=(dx*ca+dy*sa)*e,qy=(-dx*sa+dy*ca)/e;float d=sqrtf(qx*qx+qy*qy);if(d<d1){d2=d1;d1=d;bi=a;bj=b;}else if(d<d2)d2=d;}
    float edge=d2-d1,on=r(bi,bj,seed+4)<dens?1:0,p=edge*3.2f;p=p>1?1:p;p=1-(1-p)*(1-p);H[y*N+x]=on*p*(.55f+.45f*r(bi,bj,seed+5));T[y*N+x]=on?r(bi,bj,seed+6):-1;}}
int main(){size_t n=(size_t)N*N;float*H=malloc(n*4),*T=malloc(n*4);char f[32];int g[3]={230,430,900};float de[3]={.62f,.75f,.9f};
  for(int k=0;k<3;k++){strat(g[k],10+k*20,de[k],H,T);sprintf(f,"h%d.f32",k);FILE*o=fopen(f,"wb");fwrite(H,4,n,o);fclose(o);sprintf(f,"t%d.f32",k);o=fopen(f,"wb");fwrite(T,4,n,o);fclose(o);}}
