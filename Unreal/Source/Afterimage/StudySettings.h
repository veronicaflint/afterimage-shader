#pragma once

#include "CoreMinimal.h"

namespace AfterimageStudy
{
    struct FControl { const TCHAR* Key; const TCHAR* Label; float Min, Max; };
    inline constexpr FControl Controls[] = {
        {TEXT("PointCloud"),TEXT("Point cloud"),0,1}, {TEXT("Intensity"),TEXT("Intensity"),0,1},
        {TEXT("GaussianEdge"),TEXT("Gaussian edge"),0,1}, {TEXT("EdgeWidth"),TEXT("Edge width"),.1f,3},
        {TEXT("Density"),TEXT("Density"),8,150}, {TEXT("Radius"),TEXT("Radius"),.25f,2},
        {TEXT("Stretch"),TEXT("Stretch"),1,4}, {TEXT("Softness"),TEXT("Softness"),0,1},
        {TEXT("Scatter"),TEXT("Scatter"),0,.2f}, {TEXT("Erosion"),TEXT("Erosion"),0,1},
        {TEXT("Voltage"),TEXT("Voltage"),0,5}, {TEXT("Reach"),TEXT("Reach"),0,.32f},
        {TEXT("Speed"),TEXT("Speed"),0,4}, {TEXT("Signal"),TEXT("Signal"),0,1}
    };
    inline constexpr const TCHAR* Looks[]={TEXT("Porcelain"),TEXT("Drift"),TEXT("Kirlian"),TEXT("Afterimage"),TEXT("Ember")};
}
