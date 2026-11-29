import { Building2, Globe, Lock } from 'lucide-react';
import type { AccessScope } from '../types/dms';

interface AccessScopeIconProps {
  scope: AccessScope;
  className?: string;
}

export function AccessScopeIcon({ scope, className = 'w-4 h-4' }: AccessScopeIconProps) {
  if (scope === 'organization') {
    return <Globe className={className} aria-hidden="true" />;
  }
  if (scope === 'department') {
    return <Building2 className={className} aria-hidden="true" />;
  }
  return <Lock className={className} aria-hidden="true" />;
}
