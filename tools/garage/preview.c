#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
// ras in out.ppm W H az pitch cx cy cz scale : in = int n; per tri 9 pos float + 3 rgb float
int main(int c,char**v){FILE*f=fopen(v[1],"rb");int n;fread(&n,4,1,f);float*T=malloc(48L*n);fread(T,48,n,f);fclose(f);int W=atoi(v[3]),H=atoi(v[4]);float az=atof(v[5]),pt=atof(v[6]),cx=atof(v[7]),cy=atof(v[8]),cz=atof(v[9]),S=atof(v[10]);
float*Z=malloc(4L*W*H);unsigned char*I=malloc(3L*W*H);for(int i=0;i<W*H;i++){Z[i]=-1e9;I[3*i]=150;I[3*i+1]=165;I[3*i+2]=180;}
float ca=cos(az),sa=sin(az),cp=cos(pt),sp=sin(pt);
for(int i=0;i<n;i++){float*t=T+12*i,p[3][3];for(int k=0;k<3;k++){float x=t[3*k]-cx,y=t[3*k+1]-cy,z=t[3*k+2]-cz;float X=ca*x-sa*z,Zz=sa*x+ca*z;p[k][0]=W/2+S*X;p[k][1]=H/2-S*(cp*y-sp*Zz);p[k][2]=cp*Zz+sp*y;}
float e1[3],e2[3],m[3];for(int j=0;j<3;j++){e1[j]=t[3+j]-t[j];e2[j]=t[6+j]-t[j];}m[0]=e1[1]*e2[2]-e1[2]*e2[1];m[1]=e1[2]*e2[0]-e1[0]*e2[2];m[2]=e1[0]*e2[1]-e1[1]*e2[0];float l=sqrtf(m[0]*m[0]+m[1]*m[1]+m[2]*m[2])+1e-20f;float vx=sa*cp,vy=sp,vz=ca*cp;float s=(m[0]*vx+m[1]*vy+m[2]*vz)<0?-1:1;float d=.42+.5*fmaxf(0,s*(m[0]*.3+m[1]*.85+m[2]*.42)/l)+.12*fabsf(m[0]/l);
float a=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[2][0]-p[0][0])*(p[1][1]-p[0][1]);if(fabsf(a)<1e-9)continue;int x0=fmaxf(0,floorf(fminf(p[0][0],fminf(p[1][0],p[2][0])))),x1=fminf(W-1,ceilf(fmaxf(p[0][0],fmaxf(p[1][0],p[2][0])))),y0=fmaxf(0,floorf(fminf(p[0][1],fminf(p[1][1],p[2][1])))),y1=fminf(H-1,ceilf(fmaxf(p[0][1],fmaxf(p[1][1],p[2][1]))));
for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float w1=((x-p[0][0])*(p[2][1]-p[0][1])-(p[2][0]-p[0][0])*(y-p[0][1]))/a,w2=((p[1][0]-p[0][0])*(y-p[0][1])-(x-p[0][0])*(p[1][1]-p[0][1]))/a;if(w1<0||w2<0||w1+w2>1)continue;float z=p[0][2]+w1*(p[1][2]-p[0][2])+w2*(p[2][2]-p[0][2]);if(z>Z[y*W+x]){Z[y*W+x]=z;for(int j=0;j<3;j++)I[3*(y*W+x)+j]=fminf(255,255*d*t[9+j]);}}}
f=fopen(v[2],"wb");fprintf(f,"P6 %d %d 255\n",W,H);fwrite(I,3,W*H,f);}
