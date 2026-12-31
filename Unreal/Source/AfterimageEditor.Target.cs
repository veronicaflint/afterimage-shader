using UnrealBuildTool;

public class AfterimageEditorTarget : TargetRules
{
    public AfterimageEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Afterimage");
    }
}
