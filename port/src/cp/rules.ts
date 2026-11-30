/**
 * org.adl.parsers.util.adlrules.manifest.*Rules: the application-profile constants, copied from the
 * classes (AMIN/AMAX: multiplicity in an aggregation package, RMIN/RMAX: in a resource package,
 * VALUESPM: smallest permitted maximum length of the value, -1 = none).
 */
export const ADLCPDatafromlmsRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, SPM: -1, VALUESPM: 255 } as const;
export const ADLCPLocationRules = { MIN: 0, MAX: 1, VALUESPM: 2000 } as const;
export const ADLCPMasteryscoreRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, SPM: -1, VALUESPM: 255 } as const;
export const ADLCPMaxtimeallowedRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, SPM: -1, VALUESPM: 13 } as const;
export const ADLCPPrerequisitesRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, SPM: -1, VALUESPM: 255 } as const;
export const ADLCPScormtypeRules = { MIN: 1, MAX: 1, VOCAB: ["asset", "sco"] } as const;
export const ADLCPTimelimitactionRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: -1, VOCAB: ["exit,message", "exit,no message", "continue,message", "continue,no message"] } as const;
export const ADLCPTypeRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: 255, VOCAB: ["aicc_script"] } as const;
export const DefaultRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: -1 } as const;
export const FileRules = { MIN: 0, MAX: -1, SPM: -1 } as const;
export const HrefRules = { MIN: 0, MAX: 1, VALUESPM: 2000 } as const;
export const IdentifierrefRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: 2000, VOCAB: [""] } as const;
export const IdentifierRules = { MIN: 1, MAX: 1, VALUESPM: 2000 } as const;
export const IsvisibleRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: -1, VOCAB: ["true", "false"] } as const;
export const ItemRules = { AMIN: 1, AMAX: -1, RMIN: 0, RMAX: 0, SPM: -1 } as const;
export const ManifestRules = { MIN: 0, MAX: -1, SPM: -1 } as const;
export const MetadataRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 1, MIN: 0, MAX: 1 } as const;
export const OrganizationRules = { AMIN: 1, AMAX: -1, RMIN: 0, RMAX: 0, SPM: -1 } as const;
export const OrganizationsRules = { MIN: 1, MAX: 1, SPM: -1 } as const;
export const ParametersRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: 1000 } as const;
export const ResourceRules = { MIN: 0, MAX: -1, SPM: -1 } as const;
export const ResourcesRules = { MIN: 1, MAX: 1, SPM: -1 } as const;
export const SchemaRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 1, MIN: 0, MAX: 1, VALUESPM: 100, VOCAB: ["ADL SCORM"] } as const;
export const SchemaversionRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 1, MIN: 0, MAX: 1, VALUESPM: 20, VOCAB: ["1.2"] } as const;
export const StructureRules = { AMIN: 0, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: 200 } as const;
export const TitleRules = { AMIN: 1, AMAX: 1, RMIN: 0, RMAX: 0, VALUESPM: 200 } as const;
export const TypeRules = { MIN: 1, MAX: 1, VALUESPM: 1000, VOCAB: ["webcontent"] } as const;
export const VersionRules = { MIN: 0, MAX: 1, VALUESPM: 20 } as const;
