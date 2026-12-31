using UnrealBuildTool;

public class AfterimageTarget : TargetRules
{
    public AfterimageTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Afterimage");
    }
}
