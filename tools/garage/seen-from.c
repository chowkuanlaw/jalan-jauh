// Marks triangles of a cabin that can be seen from the seats.
// gcc -O3 -march=native -ffast-math seen-from.c -o seen-from -lm -fopenmp ; seen-from in out eyes
// in: int count, float[9] per triangle. eyes: float x,y,z each. out: one byte per triangle.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
typedef struct{float lo[3],hi[3];int l,r,a,n;}N;
static float*T,*C;static int*O,nn,ax;static N*nd;
static int cmp(const void*a,const void*b){float d=C[3**(int*)a+ax]-C[3**(int*)b+ax];return d<0?-1:d>0;}
static int build(int a,int n){int k=nn++;for(int j=0;j<3;j++){nd[k].lo[j]=1e9;nd[k].hi[j]=-1e9;}
 for(int i=a;i<a+n;i++)for(int v=0;v<9;v++){float x=T[9*O[i]+v];int j=v%3;if(x<nd[k].lo[j])nd[k].lo[j]=x;if(x>nd[k].hi[j])nd[k].hi[j]=x;}
 nd[k].a=a;nd[k].n=n;nd[k].l=-1;if(n<=4)return k;float b=-1;for(int j=0;j<3;j++)if(nd[k].hi[j]-nd[k].lo[j]>b){b=nd[k].hi[j]-nd[k].lo[j];ax=j;}
 qsort(O+a,n,4,cmp);int l=build(a,n/2),r=build(a+n/2,n-n/2);nd[k].l=l;nd[k].r=r;return k;}
static int blocked(const float*o,const float*d){float inv[3]={1/d[0],1/d[1],1/d[2]};int st[96],s=0;st[s++]=0;
 while(s){N*q=nd+st[--s];float t0=1e-4f,t1=1;for(int j=0;j<3;j++){float a=(q->lo[j]-o[j])*inv[j],b=(q->hi[j]-o[j])*inv[j];if(a>b){float t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;}if(t0>t1)continue;
 if(q->l>=0){st[s++]=q->l;st[s++]=q->r;continue;}
 for(int i=q->a;i<q->a+q->n;i++){float*p=T+9*O[i],e[3],f[3],h[3],w[3],c[3];for(int j=0;j<3;j++){e[j]=p[3+j]-p[j];f[j]=p[6+j]-p[j];w[j]=o[j]-p[j];}
 h[0]=d[1]*f[2]-d[2]*f[1];h[1]=d[2]*f[0]-d[0]*f[2];h[2]=d[0]*f[1]-d[1]*f[0];float D=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];if(fabsf(D)<1e-13f)continue;D=1/D;float u=D*(w[0]*h[0]+w[1]*h[1]+w[2]*h[2]);if(u<0||u>1)continue;
 c[0]=w[1]*e[2]-w[2]*e[1];c[1]=w[2]*e[0]-w[0]*e[2];c[2]=w[0]*e[1]-w[1]*e[0];float v=D*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]);if(v<0||u+v>1)continue;if(D*(f[0]*c[0]+f[1]*c[1]+f[2]*c[2])>1e-5f&&D*(f[0]*c[0]+f[1]*c[1]+f[2]*c[2])<.9995f)return 1;}}return 0;}
int main(int c,char**v){FILE*f=fopen(v[1],"rb");int n;fread(&n,4,1,f);T=malloc(36L*n);fread(T,36,n,f);fclose(f);O=malloc(4L*n);C=malloc(12L*n);nd=malloc(sizeof(N)*2L*n+64);
 float E[300];f=fopen(v[3],"rb");int ne=fread(E,12,100,f);fclose(f);
 for(int i=0;i<n;i++){O[i]=i;for(int j=0;j<3;j++)C[3*i+j]=T[9*i+j]+T[9*i+3+j]+T[9*i+6+j];}build(0,n);unsigned char*R=calloc(n,1);
 static const float W[7][2]={{.3333f,.3333f},{.08f,.08f},{.84f,.08f},{.08f,.84f},{.46f,.46f},{.46f,.08f},{.08f,.46f}};
 #pragma omp parallel for schedule(dynamic,512)
 for(int i=0;i<n;i++){float*p=T+9*i;int s=0;for(int e=0;e<ne&&!s;e++)for(int k=0;k<7&&!s;k++){float o[3],d[3],l=0;for(int j=0;j<3;j++)o[j]=p[j]+W[k][0]*(p[3+j]-p[j])+W[k][1]*(p[6+j]-p[j]);
   for(int j=0;j<3;j++){d[j]=E[3*e+j]-o[j];l+=d[j]*d[j];}l=sqrtf(l);
   // Nobody turns round far enough to see what is behind the seats.
   if(d[2]<-.3f*l)continue;
   for(int j=0;j<3;j++){o[j]+=d[j]/l*.0006f;d[j]+=1e-7f;}if(!blocked(o,d))s=1;}R[i]=s;}
 f=fopen(v[2],"wb");fwrite(R,1,n,f);fclose(f);return 0;}
