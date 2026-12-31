#include "Afterimage.h"
#include "StudySettings.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

using namespace AfterimageStudy;

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, Afterimage, "Afterimage");

namespace
{
    FString DataPath(const FString& Name)
    {
        return FPaths::ProjectContentDir()/TEXT("StudyData")/(Name+TEXT(".bytes"));
    }
    FLinearColor VectorColor(const FVector& V) { return FLinearColor(V.X,V.Y,V.Z,0); }
}

AAfterimageMode::AAfterimageMode()
{
    DefaultPawnClass=nullptr;
    HUDClass=AAfterimageHUD::StaticClass();
}

void UStudyLens::GetCameraView(float DeltaTime,FMinimalViewInfo& View)
{
    Super::GetCameraView(DeltaTime,View);
    View.OffCenterProjectionOffset=FVector2D(Offset,0);
}

void AAfterimageHUD::BeginPlay()
{
    Super::BeginPlay();
    if(UGameplayStatics::GetCurrentLevelName(this)!=TEXT("Interactive")) return;
    AActor* CameraRig=GetWorld()->SpawnActor<AActor>();
    Lens=NewObject<UStudyLens>(CameraRig);
    CameraRig->SetRootComponent(Lens);
    Lens->RegisterComponent();
    Lens->SetWorldLocation(FVector(-240,0,0));
    Lens->Activate();
    Lens->SetConstraintAspectRatio(false);
    Lens->bOverrideAspectRatioAxisConstraint=true;
    Lens->SetAspectRatioAxisConstraint(AspectRatio_MaintainXFOV);
    PlayerOwner->bAutoManageActiveCameraTarget=false;
    PlayerOwner->SetViewTarget(CameraRig);
    PlayerOwner->bShowMouseCursor=true;
    PlayerOwner->SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false)
        .SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock));

    Subject=GetWorld()->SpawnActor<AActor>();
    for(int I=0;I<4;I++)
    {
        auto* Part=NewObject<UProceduralMeshComponent>(Subject);
        if(I==0) Subject->SetRootComponent(Part);
        else Part->SetupAttachment(Parts[0]);
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->SetCastShadow(false);
        Part->SetBoundsScale(3.f);
        Part->RegisterComponent();
        Parts.Add(Part);
    }
    const bool HasPrimary=FPaths::FileExists(DataPath(TEXT("Primary")));
    Models={HasPrimary?TEXT("Mask"):TEXT("Knot"),HasPrimary?TEXT("Knot"):TEXT("Ripple"),TEXT("Sphere"),TEXT("Street")};
    Active=true;
    Choose(3);
    if(Active) Shape(0);
    if(FParse::Param(FCommandLine::Get(),TEXT("AfterimageCheck"))) CheckFrame=0;
}

void AAfterimageHUD::Shape(int Index)
{
    const FString Path=DataPath(Models[Index]==TEXT("Mask") ? FString(TEXT("Primary")) : Models[Index]);
    if(!Source.Load(Path))
    {
        UE_LOG(LogTemp,Error,TEXT("Afterimage | Missing or invalid geometry %s"),*Path);
        Active=false;
        return;
    }
    Model=Index;
    Source.Apply(Parts[0]);
    const FStudyMesh Samples=Source.Scatter(Model==3?67500:26000);
    Samples.Apply(Parts[1]);
    Samples.Apply(Parts[2]);
    Fit();
    Captured=false;
    if(Sensor!=0) Rescan();
    UE_LOG(LogTemp,Display,TEXT("Afterimage | Model %s  %d triangles"),*Models[Model],Source.Tri.Num()/3);
}

void AAfterimageHUD::Choose(int Index)
{
    Look=Index;
    Mats.Reset();
    for(int I=0;I<4;I++)
    {
        FString Name=FString(TEXT("MI_"))+Looks[Look]+(I>0 ? TEXT("_Air") : TEXT(""));
        FString Path=TEXT("/Game/Afterimage/")+Name+TEXT(".")+Name;
        auto* Base=LoadObject<UMaterialInterface>(nullptr,*Path);
        if(!Base) { Active=false; UE_LOG(LogTemp,Error,TEXT("Afterimage | Missing %s"),*Path); return; }
        auto* Mat=UMaterialInstanceDynamic::Create(Base,this);
        Parts[I]->SetMaterial(0,Mat);
        if(I>0) Mat->SetScalarParameterValue(TEXT("Layer"),I-1);
        Mats.Add(Mat);
    }
    Values.Reset();
    for(const FControl& C:Controls)
    {
        FName Key(C.Key);
        const bool Air=Key==TEXT("GaussianEdge") || Key==TEXT("Scatter") || Key==TEXT("Reach");
        Values.Add(Mats[Air?1:0]->K2_GetScalarParameterValue(Key));
    }
    Sensor=0; Test=-1; Push=false; Captured=false; Output=0;
    ClearBrush();
}

void AAfterimageHUD::Compare(int Index)
{
    Choose(3);
    Test=Index;
    Values[1]=.72f; Values[2]=Index==1?.93f:0; Values[3]=Index==2?2.35f:.28f; Values[10]=1.5f;
}

void AAfterimageHUD::Fit()
{
    Yaw=Model==3 ? 35 : -17;
    Pitch=Model==3 ? 27 : 2;
    Zoom=1;
    Pose();
    ClearBrush();
}

void AAfterimageHUD::Pose()
{
    // Player restarts can briefly switch back to a spectator after BeginPlay.
    if(PlayerOwner->GetViewTarget()!=Lens->GetOwner()) PlayerOwner->SetViewTarget(Lens->GetOwner());
    const bool City=Model==3;
    FQuat Rotation=FRotator(Pitch,0,0).Quaternion()*FRotator(0,Yaw,City?0:-5).Quaternion();
    Subject->SetActorRotation(Rotation);
    Focal=(City?2.38f:3.35f)*Zoom*FMath::Min(1.f,(Width-Panel)/Height);
    Lens->Offset=Panel/Width;
    Lens->SetFieldOfView(2.f*FMath::RadiansToDegrees(FMath::Atan(Width/Height/Focal)));
    if(CheckFrame==55)
    {
        FVector Eye; FRotator Aim;
        PlayerOwner->GetPlayerViewPoint(Eye,Aim);
        FVector2D Screen=FVector2D::ZeroVector;
        PlayerOwner->ProjectWorldLocationToScreen(Subject->GetActorLocation(),Screen);
        UE_LOG(LogTemp,Display,TEXT("Afterimage | View %s lens %s aim %s actor %s screen %s bounds %s visible %d recent %d"),
            *Eye.ToString(),*Lens->GetComponentLocation().ToString(),*Aim.ToString(),*Subject->GetActorLocation().ToString(),
            *Screen.ToString(),*Parts[0]->Bounds.BoxExtent.ToString(),int(Parts[0]->IsVisible()),int(Parts[0]->WasRecentlyRendered()));
    }
}

void AAfterimageHUD::Style(int Index)
{
    Sensor=Index; Test=-1; Push=true; Output=0;
    if(Values[0]<=0) Values[0]=1;
    ClearBrush();
    if(Sensor==0) Captured=false;
    else if(!Captured) Rescan();
    else Sample();
}

void AAfterimageHUD::Rescan()
{
    ClearBrush();
    Scan.Capture(Source,Subject->GetActorTransform(),Focal);
    Captured=true;
    Sample();
}

void AAfterimageHUD::Sample()
{
    Scan.Sample(Sensor,Values[4]).Apply(Parts[3]);
}

void AAfterimageHUD::ClearBrush()
{
    Held=false;
    for(auto& S:Strokes) S.End=-10;
}

void AAfterimageHUD::Release()
{
    if(Held) Strokes[0].End=Now;
    Held=false;
}

void AAfterimageHUD::Press(const FVector2D& Cursor)
{
    const auto& Transform=Subject->GetActorTransform();
    FVector Point;
    bool Found;
    if(Sensor!=0) Found=Scan.Pick(Transform,Focal,Cursor,Point);
    else Found=Source.Pick(Transform.InverseTransformVector(FVector(1,Cursor.X/Focal,Cursor.Y/Focal)),
        Transform.InverseTransformPosition(FVector(-240,0,0)),Point);
    if(!Found) { Release(); return; }
    if(Held && (Point-Strokes[0].Point).Size()<2.7) return;
    Release();
    Strokes[2]=Strokes[1]; Strokes[1]=Strokes[0];
    Strokes[0]={Point,Now,MAX_flt};
    Held=true;
}

void AAfterimageHUD::Sync()
{
    FVector Weights=FVector::ZeroVector;
    for(int I=0;I<3;I++)
    {
        const auto& S=Strokes[I];
        const float T=FMath::Max(0.f,Now-S.End), Age=FMath::Max(0.f,Now-S.Start);
        if(T>=1.55f || Values[0]<=0) continue;
        const float Kick=.74f*FMath::Sin(15*Age)*FMath::Exp(-4.7f*Age);
        const float Hold=.83f*(1-FMath::Exp(-28*FMath::Min(Age,S.End-S.Start)));
        Weights[I]=(Kick+Hold*FMath::Cos(9*T)*FMath::Exp(-4.3f*T))/(1+.33f*I);
        const FName Key(*FString::Printf(TEXT("Hit%d"),I));
        const auto Hit=VectorColor(Subject->GetActorTransform().TransformPosition(S.Point)*.01);
        for(auto& Mat:Mats) Mat->SetVectorParameterValue(Key,Hit);
    }
    Pressure=Weights.X;
    for(auto& Mat:Mats)
    {
        for(int I=0;I<Values.Num();I++) Mat->SetScalarParameterValue(Controls[I].Key,Values[I]);
        Mat->SetScalarParameterValue(TEXT("Output"),Output);
        Mat->SetScalarParameterValue(TEXT("Style"),Sensor);
        Mat->SetScalarParameterValue(TEXT("City"),Model==3?1:0);
        Mat->SetScalarParameterValue(TEXT("Brush"),.16f/Zoom);
        Mat->SetScalarParameterValue(TEXT("Clock"),Seconds);
        Mat->SetVectorParameterValue(TEXT("Pressure"),VectorColor(Weights));
    }
    const bool Air=Output==0 && Values[13]>0;
    Parts[1]->SetVisibility(Air && (Values[10]>0 || Values[1]>0 || Values[0]>0));
    Parts[2]->SetVisibility(Air && Values[2]>0 && Values[1]>0 && Values[0]<1);
    Parts[3]->SetVisibility(Sensor!=0 && ((Output==0 && Values[0]>0) || Output==6));
}

void AAfterimageHUD::DrawHUD()
{
    Super::DrawHUD();
    if(!Active || !Canvas || Canvas->SizeY<1 || Canvas->SizeX<1) return;
    Scale=FMath::Min3(Canvas->SizeX/1030.f,Canvas->SizeY/752.f,FMath::Max(1.f,Canvas->SizeY/880.f));
    Width=Canvas->SizeX/Scale; Height=Canvas->SizeY/Scale;
    Panel=Hidden?0:336;
    Now=GetWorld()->GetRealTimeSeconds();
    if(!Paused) Seconds+=GetWorld()->GetDeltaSeconds();
    if(CheckFrame>=0) Check();
    else HandleInput();
    if(!Hidden) PanelUI();
    Pose();
    Sync();
    Last=Mouse; WasDown=Down;
}
