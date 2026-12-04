import type { NavActivityProps } from './types';

type Instance = {
  update: (p: NavActivityProps) => Promise<void>;
  end: (policy?: 'default' | 'immediate', p?: NavActivityProps) => Promise<void>;
};

/** Solo iPhone (NavActivity.ios.tsx): en Android y web no hay Live Activity. */
const NavActivity:
  { start: (p: NavActivityProps) => Instance; getInstances: () => Instance[] } | undefined =
  undefined;
export default NavActivity;
