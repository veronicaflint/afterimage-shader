#include "Afterimage.h"
#include "StudySettings.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "HAL/FileManager.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

using namespace AfterimageStudy;

namespace
{
    const FLinearColor Mint(.23f,.91f,.71f), Ink(.004f,.006f,.011f), Slate(.013f,.021f,.034f);
    const FLinearColor Dim(.42f,.52f,.63f), White(1,1,1);
    const TCHAR* Tests[]={TEXT("Baseline"),TEXT("Gaussian"),TEXT("Rim")};
    const TCHAR* Styles[]={TEXT("Original"),TEXT("LiDAR"),TEXT("Kinect v1"),TEXT("ToF")};
    const TCHAR* Details[]={TEXT("Surface samples"),TEXT("Angular sweeps  /  range"),TEXT("Structured light  /  depth"),TEXT("Time of flight  /  return")};
    const TCHAR* Channels[]={TEXT("Composite"),TEXT("Splats"),TEXT("Edge"),TEXT("Charge"),TEXT("Coverage"),TEXT("Emission"),TEXT("Points")};
}

void AAfterimageHUD::HandleInput()
{
    const FKey Numbers[]={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five};
    for(int I=0;I<5;I++) if(PlayerOwner->WasInputKeyJustPressed(Numbers[I])) Choose(I);
    if(PlayerOwner->WasInputKeyJustPressed(EKeys::SpaceBar)) Paused=!Paused;
    if(PlayerOwner->WasInputKeyJustPressed(EKeys::Tab)) Shape((Model+1)%4);
    if(PlayerOwner->WasInputKeyJustPressed(EKeys::H)) Hidden=!Hidden;
    if(PlayerOwner->WasInputKeyJustPressed(EKeys::R)) Choose(Look);

    float X=0,Y=0;
    bool Touch=false;
    PlayerOwner->GetInputTouchState(ETouchIndex::Touch1,X,Y,Touch);
    const bool Valid=Touch || PlayerOwner->GetMousePosition(X,Y);
    Mouse=Valid ? FVector2D(X/Scale,Y/Scale) : FVector2D(-1,-1);
    Right=PlayerOwner->IsInputKeyDown(EKeys::RightMouseButton);
    Down=Valid && (Touch || Right || PlayerOwner->IsInputKeyDown(EKeys::LeftMouseButton)
        || PlayerOwner->WasInputKeyJustPressed(EKeys::LeftMouseButton));
    Clicked=Down && !WasDown;
    const bool Inside=Valid && Mouse.X<Width-Panel && (Hidden || (Mouse.Y>68 && Mouse.Y<Height-81));
    if(Inside)
    {
        if(PlayerOwner->WasInputKeyJustPressed(EKeys::MouseScrollUp)) Zoom=FMath::Min(3.f,Zoom*1.12f);
        if(PlayerOwner->WasInputKeyJustPressed(EKeys::MouseScrollDown)) Zoom=FMath::Max(.65f,Zoom/1.12f);
    }
    if(Clicked)
    {
        Dragging=Inside;
        Painting=Push && Values[0]>0 && !Right;
    }
    if(!Down) { Dragging=false; Slider=-1; }
    if(Dragging && Painting && Inside)
        Press(FVector2D((2*Mouse.X-Width+Panel)/Height,1-2*Mouse.Y/Height));
    else Release();
    if(Dragging && !Painting && !Clicked)
    {
        Yaw-=(Mouse.X-Last.X)*.36f;
        Pitch=FMath::Clamp(Pitch-float(Mouse.Y-Last.Y)*.36f,Model==3?3.f:-85.f,85.f);
    }
}

void AAfterimageHUD::LabelAt(float X,float Y,const FString& Label,FLinearColor Color,float FontSize,float Center)
{
    UFont* Font=GEngine->GetMediumFont();
    float W=0,H=0;
    GetTextSize(Label,W,H,Font,1);
    const float FontScale=FontSize/FMath::Max(1.f,H);
    DrawText(Label,Color,(X+(Center>0?(Center-W*FontScale)*.5f:0))*Scale,(Y-FontSize*.5f)*Scale,Font,FontScale*Scale);
}

bool AAfterimageHUD::Button(float X,float Y,float W,const FString& Label,bool On)
{
    const bool Hover=Mouse.X>=X && Mouse.X<X+W-3 && Mouse.Y>=Y && Mouse.Y<Y+32;
    DrawRect(On?Mint:Hover?FLinearColor(.04f,.08f,.11f):Slate,X*Scale,Y*Scale,(W-3)*Scale,32*Scale);
    LabelAt(X,Y+16,Label,On?Ink:White,16,W-3);
    return Hover && Clicked && !Right;
}

void AAfterimageHUD::PanelUI()
{
    const float Left=Width-Panel;
    DrawRect(Ink,Left*Scale,0,Panel*Scale,Height*Scale);
    for(int I=0;I<4;I++) if(Button(20+I*80,20,80,Models[I],Model==I)) Shape(I);
    if(Button(Left-199,20,44,TEXT("-"))) Zoom=FMath::Max(.65f,Zoom/1.2f);
    if(Button(Left-155,20,91,FString::Printf(TEXT("Fit  %d%%"),FMath::RoundToInt(Zoom*100)))) Fit();
    if(Button(Left-64,20,44,TEXT("+"))) Zoom=FMath::Min(3.f,Zoom*1.2f);
    float X=(Left-628)*.5f;
    for(int I=0;I<5;I++) if(Button(X+I*108,Height-73,108,Looks[I],Look==I)) Choose(I);
    if(Button(X+540,Height-73,88,Paused?TEXT("Resume"):TEXT("Pause"),Paused)) Paused=!Paused;
    const FString Hint=Push && Values[0]>0 ? TEXT("Drag to push   /   Right drag to orbit") : TEXT("Drag to orbit");
    LabelAt(0,Height-23,Hint+TEXT("     /     Wheel to zoom     /     R reset     /     H hide"),Dim,14,Left);
    X=Left+18;
    LabelAt(X,32,TEXT("A F T E R I M A G E"),Mint,20);
    LabelAt(X+219,32,TEXT("EDGE STUDY"),Dim,13);
    for(int I=0;I<3;I++) if(Button(X+I*101,58,101,Tests[I],Test==I)) Compare(I);
    float Y=113;
    for(int I=0;I<Values.Num();I++)
    {
        LabelAt(X,Y,Controls[I].Label,I<4?Mint:Dim,16);
        const float Track=X+115, Span=124, Low=Controls[I].Min, High=Controls[I].Max;
        if(Clicked && Mouse.X>Track-8 && Mouse.X<Track+Span+8 && FMath::Abs(Mouse.Y-Y)<12) Slider=I;
        if(Slider==I && Down)
        {
            const float T=FMath::Clamp(float(Mouse.X-Track)/Span,0.f,1.f);
            const float V=FMath::Lerp(Low,High,T);
            const float Next=I==4?FMath::RoundToFloat(V):FMath::RoundToFloat(V*100)*.01f;
            if(I==0 && Values[I]==0 && Next>0) Push=true;
            if(I==0 && Next==0) ClearBrush();
            bool Rebuild=I==4 && Sensor!=0 && Values[I]!=Next;
            Values[I]=Next;
            if(Rebuild) Sample();
            Test=-1;
        }
        float Fill=Span*(Values[I]-Low)/(High-Low);
        DrawRect(Slate,Track*Scale,(Y-1)*Scale,Span*Scale,3*Scale);
        DrawRect(I<4?Mint:Dim,Track*Scale,(Y-1)*Scale,Fill*Scale,3*Scale);
        DrawRect(White,(Track+Fill-2)*Scale,(Y-6)*Scale,5*Scale,12*Scale);
        FString Value=(I==0 || I==2)?FString::Printf(TEXT("%d%%"),FMath::RoundToInt(Values[I]*100))
            : I==4 ? FString::Printf(TEXT("%.0f"),Values[I]) : FString::Printf(TEXT("%.2f"),Values[I]);
        LabelAt(X+252,Y,Value,White,15,45);
        Y+=26;
        if(I==3) { DrawRect(Slate,X*Scale,(Y-8)*Scale,298*Scale,Scale); Y+=11; }
    }
    Y+=7;
    LabelAt(X,Y,TEXT("POINT CLOUD"),Mint,13);
    LabelAt(X+114,Y,Details[Sensor],Dim,14);
    Y+=17;
    for(int I=0;I<4;I++) if(Button(X+76*I,Y,76,Styles[I],Sensor==I && Values[0]>0)) Style(I);
    Y+=37;
    if(Button(X,Y,101,TEXT("Orbit"),!Push || Values[0]==0)) Push=false;
    if(Button(X+101,Y,101,TEXT("Push"),Push && Values[0]>0)) { Push=true; if(Values[0]==0) Style(Sensor); }
    if(Sensor!=0) { if(Button(X+202,Y,101,TEXT("Rescan"))) Rescan(); }
    else if(Button(X+202,Y,101,Values[0]>0?TEXT("Cloud off"):TEXT("Cloud on")))
    {
        if(Values[0]>0) { Values[0]=0; ClearBrush(); } else Style(0);
    }
    Y+=55;
    LabelAt(X,Y,TEXT("OUTPUT"),Mint,13);
    if(Sensor!=0) LabelAt(X+189,Y,FString::Printf(TEXT("%d returns"),Scan.Points.Num()),Dim,14);
    Y+=15;
    for(int I=0;I<7;I++)
    {
        const bool Hit=I<3 ? Button(X+I*101,Y,101,Channels[I],Output==I) :
            Button(X+(I-3)*76,Y+37,76,Channels[I],Output==I);
        if(Hit) Output=I;
    }
    if(Height>=788)
    {
        DrawRect(Slate,X*Scale,(Height-78)*Scale,298*Scale,Scale);
        const bool Cloud=Values[0]>.001f;
        const TCHAR* Title=Cloud ? TEXT("POINT INTERACTION") : TEXT("EDGE COMPARISON");
        const TCHAR* A=Cloud ? TEXT("Push points away, then release them.") : TEXT("Gaussian edge spreads splats outward.");
        const TCHAR* B=Cloud ? TEXT("Orbit to inspect depth and rescan.") : TEXT("Edge width widens the rim on the mesh.");
        if(Values[0]>=1 && Values[2]>0) B=TEXT("Lower Point cloud to see Gaussian splats.");
        if(Values[1]==0 && Values[2]>0) B=TEXT("Raise Intensity to see Gaussian splats.");
        LabelAt(X,Height-60,Title,Mint,13);
        LabelAt(X,Height-39,A,Dim,15);
        LabelAt(X,Height-20,B,Dim,15);
    }
}

void AAfterimageHUD::Check()
{
    // Offscreen regression mode. Exercise the same controls as a player.
    static const TCHAR* Steps[]={TEXT("Startup"),TEXT("KnotOrRipple"),TEXT("Sphere"),TEXT("Street"),TEXT("Baseline"),
        TEXT("Gaussian"),TEXT("Rim"),TEXT("Original"),TEXT("LiDAR"),TEXT("Pushed"),TEXT("Returned"),
        TEXT("Kinect"),TEXT("ToF"),TEXT("Rescan"),TEXT("PrimaryCloud"),
        TEXT("OriginalPushed"),TEXT("OriginalReturned"),TEXT("OutputPoints")};
    Paused=true;
    if(++CheckFrame<40 || Now<NextTime) return;
    if(Step>=UE_ARRAY_COUNT(Steps)) { FPlatformMisc::RequestExit(false); return; }
    if(CheckFrame==40)
    {
        switch(Step)
        {
            case 1: Shape(1); break;
            case 2: Shape(2); break;
            case 3: Clicked=true; Mouse=FVector2D(288,32); break;
            case 4: case 5: case 6: Clicked=true; Mouse=FVector2D(Width-Panel+65+(Step-4)*101,73); break;
            case 7: Choose(3); Style(0); break;
            case 8: Clicked=true; Mouse=FVector2D(Width-Panel+128,528); break;
            case 9: Press(FVector2D::ZeroVector); NextTime=Now+.2f; break;
            case 10: Release(); NextTime=Now+1.65f; break;
            case 11: Style(2); break;
            case 12: Style(3); break;
            case 13: Yaw+=48; Pose(); Rescan(); break;
            case 14: Shape(0); Style(2); break;
            case 15: Shape(3); Style(0); Press(FVector2D::ZeroVector); NextTime=Now+.25f; break;
            case 16: Release(); NextTime=Now+1.7f; break;
            case 17: Style(2); Output=6; break;
        }
        return;
    }
    Clicked=false;
    Mouse=FVector2D(-1,-1);
    if(CheckFrame<58 || FScreenshotRequest::IsScreenshotRequested()) return;
    const FString Folder=FPaths::ConvertRelativePathToFull(FPaths::ProjectDir()/TEXT("../Saved/Native"));
    IFileManager::Get().MakeDirectory(*Folder,true);
    const FString Path=Folder/FString::Printf(TEXT("Unreal-%s.png"),Steps[Step]);
    UE_LOG(LogTemp,Display,TEXT("Afterimage | %s %s %d returns %.3f pressure"),Steps[Step],*Models[Model],Scan.Points.Num(),Pressure);
    FScreenshotRequest::RequestScreenshot(Path,false,false);
    ++Step; CheckFrame=26;
}
