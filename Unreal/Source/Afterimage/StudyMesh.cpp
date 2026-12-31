#include "Afterimage.h"
#include "Misc/FileHelper.h"
#include "ProceduralMeshComponent.h"
#include "Serialization/MemoryReader.h"

bool FStudyMesh::Load(const FString& Path)
{
    TArray<uint8> Data;
    if (!FFileHelper::LoadFileToArray(Data,*Path) || Data.Num()<8) return false;
    FMemoryReader Input(Data);
    int32 Count=0, Indices=0;
    Input << Count << Indices;
    if (Count<=0 || Indices<=0 || Indices%3!=0 || 8+36ll*Count+4ll*Indices!=Data.Num()) return false;
    P.SetNum(Count); N.SetNum(Count); Paint.SetNum(Count); Tri.SetNum(Indices);
    for (int i=0;i<Count;i++)
    {
        float X,Y,Z,A,B,C,R,G,Blue;
        Input << X << Y << Z << A << B << C << R << G << Blue;
        P[i]=FVector(-Z,X,Y)*100.;
        N[i]=FVector(-C,A,B);
        Paint[i]=FLinearColor(R,G,Blue,1).ToFColor(false);
    }
    for (int32& Id:Tri)
    {
        Input << Id;
        if (!P.IsValidIndex(Id)) return false;
    }
    return !Input.IsError();
}

void FStudyMesh::Apply(UProceduralMeshComponent* Part) const
{
    Part->CreateMeshSection(0,P,Tri,N,UV,Seed,{},{},Paint,{},false);
}

void FStudyMesh::Quad(const FVector& Point,const FVector& Normal,const FVector2D& Pair)
{
    const int K=P.Num();
    for (int J=0;J<4;J++)
    {
        P.Add(Point); N.Add(Normal); UV.Emplace(J&1,J>>1); Seed.Add(Pair);
    }
    Tri.Append({K,K+1,K+2,K+2,K+1,K+3});
}

FStudyMesh FStudyMesh::Scatter(int Count) const
{
    // Stratified triangle areas keep fine city details from swamping large flat faces.
    TArray<double> Areas;
    double Area=0;
    for(int I=0;I<Tri.Num();I+=3)
    {
        const FVector& A=P[Tri[I]];
        Area+=FVector::CrossProduct(P[Tri[I+1]]-A,P[Tri[I+2]]-A).Size();
        Areas.Add(Area);
    }
    FRandomStream Random(22);
    FStudyMesh Result;
    int T=0;
    for(int I=0;I<Count;I++)
    {
        const double Target=(I+Random.FRand())*Area/Count;
        while(T+1<Areas.Num() && Areas[T]<=Target) ++T;
        const int A=Tri[T*3], B=Tri[T*3+1], C=Tri[T*3+2];
        const float S=FMath::Sqrt(Random.FRand()), X=1-S, Y=S*Random.FRand(), Z=S-Y;
        const FVector Pos=P[A]*X+P[B]*Y+P[C]*Z;
        const FVector Normal=(N[A]*X+N[B]*Y+N[C]*Z).GetSafeNormal();
        const float R=Random.FRand();
        Result.Quad(Pos,Normal,FVector2D(R,Random.FRand()));
    }
    return Result;
}

bool FStudyMesh::Pick(const FVector& Ray,const FVector& Origin,FVector& Point) const
{
    double Closest=1000;
    for(int I=0;I<Tri.Num();I+=3)
    {
        const FVector A=P[Tri[I]], U=P[Tri[I+1]]-A, V=P[Tri[I+2]]-A;
        const FVector H=Ray^V, S=Origin-A;
        const double Det=U|H;
        if(FMath::Abs(Det)<1.e-8) continue;
        const double X=(S|H)/Det;
        if(X<0 || X>1) continue;
        const FVector Q=S^U;
        const double Y=(Ray|Q)/Det;
        if(Y<0 || X+Y>1) continue;
        const double D=(V|Q)/Det;
        if(D>0 && D<Closest) Closest=D;
    }
    Point=Origin+Ray*Closest;
    return Closest<1000;
}

// Capture a square range image from the current pose. Store reciprocal metres
// so the interpolated surface has correct perspective even on long streets.
void FRangeScan::Capture(const FStudyMesh& Source,const FTransform& Pose,float F)
{
    Focal=F;
    Model=Pose;
    TArray<FVector3f> Screen;
    Screen.Reserve(Source.P.Num());
    for(const FVector& Local:Source.P)
    {
        const FVector V=Pose.TransformPosition(Local)*.01;
        const float Inv=1.f/(2.4f+V.X);
        Screen.Emplace((1+F*V.Y*Inv)*Size*.5f-.5f,(1+F*V.Z*Inv)*Size*.5f-.5f,Inv);
    }
    Depth.Init(0,Size*Size);
    const auto& Tri=Source.Tri;
    for(int K=0;K<Tri.Num();K+=3)
    {
        const FVector3f A=Screen[Tri[K]], B=Screen[Tri[K+1]], C=Screen[Tri[K+2]], U=B-A, V=C-A;
        const float Det=U.X*V.Y-U.Y*V.X;
        if(FMath::Abs(Det)<1.e-6f) continue;
        const int X0=FMath::Max(0,FMath::CeilToInt(FMath::Min3(A.X,B.X,C.X)));
        const int X1=FMath::Min(Size-1,FMath::FloorToInt(FMath::Max3(A.X,B.X,C.X)));
        const int Y0=FMath::Max(0,FMath::CeilToInt(FMath::Min3(A.Y,B.Y,C.Y)));
        const int Y1=FMath::Min(Size-1,FMath::FloorToInt(FMath::Max3(A.Y,B.Y,C.Y)));
        for(int Y=Y0;Y<=Y1;Y++)
        for(int X=X0;X<=X1;X++)
        {
            const float S=((X-A.X)*V.Y-(Y-A.Y)*V.X)/Det, T=((Y-A.Y)*U.X-(X-A.X)*U.Y)/Det;
            float& Z=Depth[Y*Size+X];
            if(S>=0 && T>=0 && S+T<=1) Z=FMath::Max(Z,A.Z+S*U.Z+T*V.Z);
        }
    }
}

float FRangeScan::Range(float X,float Y) const
{
    if(FMath::Abs(X)>=1 || FMath::Abs(Y)>=1) return 0;
    const float V=Depth[int((Y+1)*Size*.5f)*Size+int((X+1)*Size*.5f)];
    return V>0?1/V:0;
}

FStudyMesh FRangeScan::Sample(int Style,float Density)
{
    const bool Laser=Style==1, Structured=Style==2;
    const int Rows=FMath::RoundToInt((Laser?65:Structured?183:140)*FMath::Sqrt(Density/64));
    const int Cols=Laser ? FMath::RoundToInt(Rows*3.6f) : Rows;
    const float Angle=FMath::Atan(1/Focal), Du=2.f/Cols, Dv=2.f/Rows;
    uint32 State=342;
    float Lo=100, Hi=0;
    TArray<FVector2D> Data;
    Points.Reset();
    for(int J=0;J<Rows;J++)
    for(int I=0;I<Cols;I++)
    {
        const float U=(I+.5f)*Du-1, V=(J+.5f)*Dv-1;
        const float X=Laser?FMath::Tan(U*Angle)*Focal:U, Y=Laser?FMath::Tan(V*Angle)*FMath::Sqrt(Focal*Focal+X*X):V;
        const float Z=Range(X,Y);
        if(Z<=0) continue;
        State=1664525u*State+1013904223u;
        const float Seed=State/4294967296.f, NearZ=Range(X-Du,Y);
        const float Dx=(Z-NearZ)/Du, Dy=(Z-Range(X,Y+Dv))/Dv;
        float D=Z;
        if(Structured)
        {
            const float Other=Range(X-2*Du,Y);
            if((Other>0 && Other<Z-.06f) || (NearZ==0 && Seed<.7f) || Seed<.027f) continue;
            D=720.f/FMath::RoundToFloat(720.f/Z)+(Seed-.5f)*.004f;
        }
        else if(!Laser) D+=(Seed-.5f)*.009f;
        const float Dist=Laser ? Z*FMath::Sqrt(1+(X*X+Y*Y)/(Focal*Focal)):Z;
        Lo=FMath::Min(Lo,Dist); Hi=FMath::Max(Hi,Dist);
        Data.Emplace(Dist,FMath::Min(1.f,2.15f*2.15f/(Z*Z*FMath::Sqrt(1+Dx*Dx+Dy*Dy))));
        Points.Add(Model.InverseTransformPosition(FVector(D-2.4f,X*D/Focal,Y*D/Focal)*100.));
    }
    FStudyMesh Cloud;
    for(int I=0;I<Points.Num();I++)
    {
        Data[I].X=(Data[I].X-Lo)/FMath::Max(.05f,Hi-Lo);
        Cloud.Quad(Points[I],FVector::UpVector,Data[I]);
    }
    return Cloud;
}

bool FRangeScan::Pick(const FTransform& Pose,float F,const FVector2D& Cursor,FVector& Hit) const
{
    double Best=.044*.044;
    bool Found=false;
    for(const FVector& Point:Points)
    {
        const FVector V=Pose.TransformPosition(Point);
        const double Dx=F*V.Y/(240+V.X)-Cursor.X, Dy=F*V.Z/(240+V.X)-Cursor.Y;
        if(Dx*Dx+Dy*Dy<Best) { Best=Dx*Dx+Dy*Dy; Hit=Point; Found=true; }
    }
    return Found;
}
