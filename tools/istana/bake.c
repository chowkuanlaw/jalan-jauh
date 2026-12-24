// Ambient shade and two sun visibilities per vertex. gcc -O3 -march=native -ffast-math bake.c -lm
#define main unused_main
#include "../kampung/ao.c"
#undef main
int main(int c,char**v){FILE*f=fopen(v[1],"rb");int h[2];float s[6];fread(h,4,2,f);fread(s,4,6,f);T=malloc(36L*h[0]);fread(T,36,h[0],f);float*P=malloc(24L*h[1]);fread(P,24,h[1],f);fclose(f);
 O=malloc(4L*h[0]);C=malloc(12L*h[0]);nd=malloc(sizeof(N)*2L*h[0]);for(int i=0;i<h[0];i++){O[i]=i;for(int j=0;j<3;j++)C[3*i+j]=T[9*i+j]+T[9*i+3+j]+T[9*i+6+j];}build(0,h[0]);
 unsigned char*R=malloc(3*h[1]);const int K=64;const float M=11;for(int i=0;i<h[1];i++){float*p=P+6*i,*n=p+3,t[3],b[3];if(fabsf(n[1])<.8f){t[0]=n[2];t[1]=0;t[2]=-n[0];}else{t[0]=0;t[1]=-n[2];t[2]=n[1];}float l=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int j=0;j<3;j++)t[j]*=l;b[0]=n[1]*t[2]-n[2]*t[1];b[1]=n[2]*t[0]-n[0]*t[2];b[2]=n[0]*t[1]-n[1]*t[0];
 float o[3];for(int j=0;j<3;j++)o[j]=p[j]+n[j]*.05f;float sum=0;for(int k=0;k<K;k++){float u=(k+.5f)/K,a=k*2.399963f+i*.7f,r=sqrtf(u),z=sqrtf(1-u),d[3];for(int j=0;j<3;j++)d[j]=t[j]*r*cosf(a)+b[j]*r*sinf(a)+n[j]*z+1e-7f;float m=hit(o,d,M);sum+=m>=M?1:sqrtf(m/M)*.8f;}
 float x=sum/K;R[3*i]=(unsigned char)(255*(x>1?1:x));for(int q=0;q<2;q++){float*d=s+3*q;float w=d[0]*n[0]+d[1]*n[1]+d[2]*n[2];R[3*i+1+q]=w<=.02f?0:hit(o,d,300)>=300;}}
 f=fopen(v[2],"wb");fwrite(R,3,h[1],f);fclose(f);}
