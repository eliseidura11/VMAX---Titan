#include "VmaxTrackData.h"
#include <cstdio>
using namespace vmax;
int main(){World W=MakeWorld();Driver d=MakeRefDriver(W,SpecRSX2());Kart k;FlyingStart(W,k);double t=0,prev=k.sPos,t0=-1;int n=0;
while(t<130){bool b=t0>=0&&RefBoost(k);Input i=Drive(W,k,d,b);k.boosting=b&&i.throttle>.2&&!(i.brake>.02);Step(W,k,i,1/120.);t+=1/120.;double dl=k.sPos-prev;if(dl<-W.LEN/2){double f=(W.LEN-prev)/(dl+W.LEN),c=t-(1-f)/120;if(t0>=0)printf("tur %.5f\n",c-t0);t0=c;k.boost=k.spec->boost;}prev=k.sPos;if(++n%600==0)printf("%.4f %.4f %.4f %.4f\n",k.x,k.z,k.h,k.vF);}
for(int a=1;a>=0;a--)for(int g=0;g<2;g++){k=Kart();FlyingStart(W,k);k.feel=g?&FeelGreu():&FeelAgil();printf("manual %d %s\n",a,g?"greu":"agil");for(n=1;n<=2400;n++){double q=n/120.;Input i;i.steer=sin(q*1.7)*.8;i.throttle=sin(q*.6)>-.5?1:0;i.brake=sin(q*.6)<-.7?.8:0;i.assist=a;k.boosting=q>5&&q<8;Step(W,k,i,1/120.);if(n%240==0)printf("%.4f %.4f %.4f %.4f %.3f\n",k.x,k.z,k.h,k.vF,k.impact);}}}
