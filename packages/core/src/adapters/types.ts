import type { Capability, UADefinition } from '../schema/ua.js';

export type AdapterStatus = 'stable' | 'beta' | 'planned';

export interface OutputFile {
  path: string;
  content: string;
}

export interface InputFile {
  path: string;
  content: string;
}

export interface LossyWarning {
  code: string;
  feature: string;
  message: string;
}

export interface ConvertOutput {
  platform: string;
  files: OutputFile[];
  lossyWarnings: LossyWarning[];
}

export interface Adapter {
  id: string;
  label: string;
  status: AdapterStatus;
  description: string;
  supportedCapabilities: readonly Capability[];
  detect(files: InputFile[]): boolean;
  toPlatform(ua: UADefinition): ConvertOutput;
  fromPlatform(files: InputFile[]): UADefinition;
}

export interface PlatformInfo {
  id: string;
  label: string;
  status: AdapterStatus;
  description: string;
  implemented: boolean;
}
