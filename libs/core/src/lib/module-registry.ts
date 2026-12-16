import type { ComponentType } from 'react';

export type IconName =
  | 'grid'
  | 'search'
  | 'bell'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'menu'
  | 'chevron-down'
  | 'chevron-left'
  | 'x'
  | 'home'
  | 'users'
  | 'globe'
  | 'shield'
  | 'shopping-cart'
  | 'box'
  | 'factory'
  | 'chart'
  | 'settings'
  | 'plus'
  | 'sparkles'
  | 'arrow-right'
  | 'briefcase'
  | 'layers'
  | 'workflow'
  | 'package'
  | 'file'
  | 'dots'
  | 'check'
  | 'tag';

export interface PermissionMetadata {
  id: string;
  label: string;
  description?: string;
}

export interface NavigationItem {
  id: string;
  label: string;
  path: string;
  icon?: IconName;
  permission?: string;
}

export interface ApplicationModule {
  id: string;
  name: string;
  description: string;
  route: string;
  icon: IconName;
  color: string;
  navigation: readonly NavigationItem[];
  permissions: readonly PermissionMetadata[];
  loadPage: () => Promise<{ default: ComponentType<{ module: ApplicationModule }> }>;
}

export function createModuleRegistry(
  modules: readonly ApplicationModule[]
): readonly ApplicationModule[] {
  const ids = new Set<string>();
  const routes = new Set<string>();

  for (const module of modules) {
    if (ids.has(module.id)) {
      throw new Error(`Duplicate application module id: "${module.id}"`);
    }

    if (routes.has(module.route)) {
      throw new Error(`Duplicate application module route: "${module.route}"`);
    }

    if (!module.route.startsWith('/')) {
      throw new Error(`Application module route must be absolute: "${module.route}"`);
    }

    ids.add(module.id);
    routes.add(module.route);
  }

  return Object.freeze([...modules]);
}
