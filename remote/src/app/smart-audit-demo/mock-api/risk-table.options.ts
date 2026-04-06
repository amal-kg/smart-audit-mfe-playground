import type { OptionsPool, OptionItem, UserOption } from '../models/risk-table.models';

const riskTypes: OptionItem[] = [
  { value: 'operational', label: 'Operational', tone: 'blue' },
  { value: 'financial', label: 'Financial', tone: 'purple' },
  { value: 'compliance', label: 'Compliance', tone: 'pink' },
  { value: 'technology', label: 'Technology', tone: 'lavender' },
];

const ratings: OptionItem[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const departments: OptionItem[] = [
  { value: 'hr', label: 'Human Resource' },
  { value: 'it', label: 'Information Technology' },
  { value: 'finance', label: 'Finance' },
  { value: 'legal', label: 'Legal' },
];

const users: UserOption[] = [
  { id: 'u1', name: 'Daniel Smith', avatarUrl: 'https://i.pravatar.cc/40?img=12' },
  { id: 'u2', name: 'Jenny Wilson', avatarUrl: 'https://i.pravatar.cc/40?img=5' },
  { id: 'u3', name: 'Alex Turner', avatarUrl: 'https://i.pravatar.cc/40?img=33' },
  { id: 'u4', name: 'Maria Garcia', avatarUrl: 'https://i.pravatar.cc/40?img=9' },
];

export const DEMO_OPTIONS_POOL: OptionsPool = {
  riskTypes,
  residualRatings: ratings,
  inherentRatings: ratings,
  departments,
  users,
};
