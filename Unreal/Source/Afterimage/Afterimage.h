#pragma once

#include "CoreMinimal.h"
#include "Camera/CameraComponent.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "Afterimage.generated.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;

UCLASS()
class AAfterimageMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AAfterimageMode();
};

// Leave room for the inspector without changing the orbit pivot or scan rays.
UCLASS()
class UStudyLens : public UCameraComponent
{
    GENERATED_BODY()
public:
    float Offset = 0;
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& View) override;
};

struct FStudyMesh
{
    TArray<FVector> P, N;
    TArray<int32> Tri;
    TArray<FVector2D> UV, Seed;
    TArray<FColor> Paint;
    bool Load(const FString& Path);
    void Apply(UProceduralMeshComponent* Part) const;
    void Quad(const FVector& Point, const FVector& Normal, const FVector2D& Pair);
    FStudyMesh Scatter(int Count) const;
    bool Pick(const FVector& Ray, const FVector& Origin, FVector& Point) const;
};

struct FRangeScan
{
    TArray<float> Depth;
    TArray<FVector> Points;
    FTransform Model;
    float Focal = 1;
    static constexpr int Size=512;
    void Capture(const FStudyMesh& Source, const FTransform& Pose, float F);
    float Range(float X,float Y) const;
    FStudyMesh Sample(int Style,float Density);
    bool Pick(const FTransform& Pose, float F, const FVector2D& Cursor, FVector& Hit) const;
};

struct FStudyStroke
{
    FVector Point = FVector::ZeroVector;
    float Start = 0, End = -10;
};

UCLASS()
class AAfterimageHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void BeginPlay() override;
    virtual void DrawHUD() override;
private:
    UPROPERTY() TObjectPtr<UStudyLens> Lens;
    UPROPERTY() TObjectPtr<AActor> Subject;
    UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Parts;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Mats;
    FStudyMesh Source;
    FRangeScan Scan;
    FStudyStroke Strokes[3];
    TArray<FString> Models;
    TArray<float> Values;
    int Model=0, Look=3, Sensor=0, Test=-1, Output=0, Slider=-1;
    float Yaw=-17, Pitch=-2, Zoom=1, Focal=3.35f, Seconds=0, Now=0, Pressure=0;
    float Scale=1, Width=1280, Height=800, Panel=336;
    bool Active=false, Hidden=false, Paused=false, Push=false, Held=false, Captured=false;
    bool Dragging=false, Painting=false, WasDown=false, Down=false, Clicked=false, Right=false;
    FVector2D Mouse=FVector2D::ZeroVector, Last=FVector2D::ZeroVector;
    int CheckFrame=-1, Step=0;
    float NextTime=0;
    void Shape(int Index);
    void Choose(int Index);
    void Compare(int Index);
    void Style(int Index);
    void Fit();
    void Pose();
    void Rescan();
    void Sample();
    void Sync();
    void ClearBrush();
    void Press(const FVector2D& Cursor);
    void Release();
    void HandleInput();
    void PanelUI();
    void Check();
    bool Button(float X,float Y,float W,const FString& Label,bool On=false);
    void LabelAt(float X,float Y,const FString& Label,FLinearColor Color,float FontSize=14,float Center=0);
};
