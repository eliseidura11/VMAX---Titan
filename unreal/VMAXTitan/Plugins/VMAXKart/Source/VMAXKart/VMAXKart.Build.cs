using UnrealBuildTool;

public class VMAXKart : ModuleRules
{
	public VMAXKart(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore" });
		PrivateDependencyModuleNames.AddRange(new string[] { "SlateCore", "Slate", "RenderCore" });
	}
}
