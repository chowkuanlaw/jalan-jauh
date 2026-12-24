#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float lo[3],hi[3];int l,r,a,n;}N;
static float*T;static int*O;static N*nd;static int nn;static float*C;static int ax;
static int cmp(const void*a,const void*b){float d=C[3**(int*)a+ax]-C[3**(int*)b+ax];return d<0?-1:d>0;}
static int build(int a,int n){int k=nn++;N*q=nd+k;for(int j=0;j<3;j++){q->lo[j]=1e9;q->hi[j]=-1e9;}
 for(int i=a;i<a+n;i++)for(int v=0;v<3;v++)for(int j=0;j<3;j++){float x=T[9*O[i]+3*v+j];if(x<nd[k].lo[j])nd[k].lo[j]=x;if(x>nd[k].hi[j])nd[k].hi[j]=x;}
 nd[k].a=a;nd[k].n=n;nd[k].l=-1;if(n<=4)return k;float b=-1;for(int j=0;j<3;j++)if(nd[k].hi[j]-nd[k].lo[j]>b){b=nd[k].hi[j]-nd[k].lo[j];ax=j;}
 qsort(O+a,n,sizeof(int),cmp);int l=build(a,n/2),r=build(a+n/2,n-n/2);nd[k].l=l;nd[k].r=r;return k;}
static float hit(const float*o,const float*d,float mx){float inv[3]={1/d[0],1/d[1],1/d[2]};int st[64],s=0;st[s++]=0;float best=mx;
 while(s){N*q=nd+st[--s];float t0=0,t1=best;for(int j=0;j<3;j++){float a=(q->lo[j]-o[j])*inv[j],b=(q->hi[j]-o[j])*inv[j];if(a>b){float t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;}if(t0>t1)continue;
 if(q->l>=0){st[s++]=q->l;st[s++]=q->r;continue;}
 for(int i=q->a;i<q->a+q->n;i++){float*p=T+9*O[i],e[3],f[3],h[3],w[3],c[3];for(int j=0;j<3;j++){e[j]=p[3+j]-p[j];f[j]=p[6+j]-p[j];w[j]=o[j]-p[j];}
 h[0]=d[1]*f[2]-d[2]*f[1];h[1]=d[2]*f[0]-d[0]*f[2];h[2]=d[0]*f[1]-d[1]*f[0];float D=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];if(fabsf(D)<1e-12f)continue;D=1/D;float u=D*(w[0]*h[0]+w[1]*h[1]+w[2]*h[2]);if(u<0||u>1)continue;
 c[0]=w[1]*e[2]-w[2]*e[1];c[1]=w[2]*e[0]-w[0]*e[2];c[2]=w[0]*e[1]-w[1]*e[0];float v=D*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]);if(v<0||u+v>1)continue;float t=D*(f[0]*c[0]+f[1]*c[1]+f[2]*c[2]);if(t>1e-4f&&t<best)best=t;}}return best;}
static const float MX=3.2f;
int main(int c,char**v){FILE*f=fopen(v[1],"rb");int h[2];fread(h,4,2,f);T=malloc(36L*h[0]);fread(T,36,h[0],f);float*P=malloc(24L*h[1]);fread(P,24,h[1],f);fclose(f);
 O=malloc(4L*h[0]);C=malloc(12L*h[0]);nd=malloc(sizeof(N)*2L*h[0]);for(int i=0;i<h[0];i++){O[i]=i;for(int j=0;j<3;j++)C[3*i+j]=T[9*i+j]+T[9*i+3+j]+T[9*i+6+j];}build(0,h[0]);
 unsigned char*R=malloc(h[1]);const int K=96;for(int i=0;i<h[1];i++){float*p=P+6*i,*n=p+3,t[3],b[3];if(fabsf(n[1])<.8f){t[0]=n[2];t[1]=0;t[2]=-n[0];}else{t[0]=0;t[1]=-n[2];t[2]=n[1];}float l=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int j=0;j<3;j++)t[j]*=l;b[0]=n[1]*t[2]-n[2]*t[1];b[1]=n[2]*t[0]-n[0]*t[2];b[2]=n[0]*t[1]-n[1]*t[0];
 float o[3];for(int j=0;j<3;j++)o[j]=p[j]+n[j]*.002f;float sum=0;for(int k=0;k<K;k++){float u=(k+.5f)/K,a=k*2.399963f+i*.7f,r=sqrtf(u),z=sqrtf(1-u),d[3];for(int j=0;j<3;j++)d[j]=t[j]*r*cosf(a)+b[j]*r*sinf(a)+n[j]*z+1e-7f;float m=hit(o,d,MX);m=m>=MX?1:sqrtf(m/MX)*.75f;sum+=m;}
 float x=sum/K;R[i]=(unsigned char)(255*(x>1?1:x));}
 f=fopen(v[2],"wb");fwrite(R,1,h[1],f);fclose(f);}
