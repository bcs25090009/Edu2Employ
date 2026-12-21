export type SkillCategory = 'core' | 'tools';

export interface SelectedSkillItem {
  label: string;
  normalizedKey: string;
  category: SkillCategory;
}

export interface RecommendedSkillOption {
  label: string;
  normalizedKey: string;
  category: SkillCategory;
  source: 'job_prep' | 'ai' | 'role';
}

export function normalizeSkillKey(skill: string): string {
  return skill.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function cleanSkillLabel(skill: string): string {
  return skill.trim().replace(/\s+/g, ' ');
}

export function parseSkillList(csv: string): string[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((item) => cleanSkillLabel(item))
    .filter(Boolean);
}

export function getSelectedSkillItems(
  skillsCore: string,
  skillsTools: string,
): SelectedSkillItem[] {
  const seen = new Set<string>();
  const result: SelectedSkillItem[] = [];

  for (const label of parseSkillList(skillsCore)) {
    const normalizedKey = normalizeSkillKey(label);
    if (!normalizedKey || seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);
    result.push({ label, normalizedKey, category: 'core' });
  }

  for (const label of parseSkillList(skillsTools)) {
    const normalizedKey = normalizeSkillKey(label);
    if (!normalizedKey || seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);
    result.push({ label, normalizedKey, category: 'tools' });
  }

  return result;
}

export function isSkillSelected(
  skillsCore: string,
  skillsTools: string,
  skill: string,
): boolean {
  const targetKey = normalizeSkillKey(skill);
  if (!targetKey) return false;
  return getSelectedSkillItems(skillsCore, skillsTools).some(
    (item) => item.normalizedKey === targetKey,
  );
}

export function addSkillToResumeFields(
  skillsCore: string,
  skillsTools: string,
  category: SkillCategory,
  rawSkill: string,
): {
  skillsCore: string;
  skillsTools: string;
  added: boolean;
  label: string;
  existingLabel?: string;
} {
  const label = cleanSkillLabel(rawSkill);
  const targetKey = normalizeSkillKey(label);
  if (!targetKey) {
    return { skillsCore, skillsTools, added: false, label: '' };
  }

  const existing = getSelectedSkillItems(skillsCore, skillsTools).find(
    (item) => item.normalizedKey === targetKey,
  );
  if (existing) {
    return {
      skillsCore,
      skillsTools,
      added: false,
      label: existing.label,
      existingLabel: existing.label,
    };
  }

  const coreList = parseSkillList(skillsCore);
  const toolsList = parseSkillList(skillsTools);

  if (category === 'core') {
    coreList.push(label);
  } else {
    toolsList.push(label);
  }

  return {
    skillsCore: coreList.join(', '),
    skillsTools: toolsList.join(', '),
    added: true,
    label,
  };
}

export function addMultipleSkillsToResumeFields(
  skillsCore: string,
  skillsTools: string,
  category: SkillCategory,
  rawSkills: string[],
): {
  skillsCore: string;
  skillsTools: string;
  addedCount: number;
  addedLabels: string[];
} {
  const coreList = parseSkillList(skillsCore);
  const toolsList = parseSkillList(skillsTools);
  const seen = new Set<string>([
    ...coreList.map((s) => normalizeSkillKey(s)),
    ...toolsList.map((s) => normalizeSkillKey(s)),
  ]);

  const addedLabels: string[] = [];
  for (const raw of rawSkills) {
    const label = cleanSkillLabel(raw);
    const key = normalizeSkillKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    addedLabels.push(label);
    if (category === 'core') {
      coreList.push(label);
    } else {
      toolsList.push(label);
    }
  }

  return {
    skillsCore: coreList.join(', '),
    skillsTools: toolsList.join(', '),
    addedCount: addedLabels.length,
    addedLabels,
  };
}

export function removeSkillFromResumeFields(
  skillsCore: string,
  skillsTools: string,
  skillOrKey: string,
): {
  skillsCore: string;
  skillsTools: string;
  removed: boolean;
  removedLabel?: string;
} {
  const targetKey = normalizeSkillKey(skillOrKey);
  if (!targetKey) {
    return { skillsCore, skillsTools, removed: false };
  }

  const coreList = parseSkillList(skillsCore);
  const toolsList = parseSkillList(skillsTools);
  let removedLabel: string | undefined;

  const nextCore = coreList.filter((item) => {
    if (normalizeSkillKey(item) === targetKey) {
      if (!removedLabel) removedLabel = item;
      return false;
    }
    return true;
  });

  const nextTools = toolsList.filter((item) => {
    if (normalizeSkillKey(item) === targetKey) {
      if (!removedLabel) removedLabel = item;
      return false;
    }
    return true;
  });

  return {
    skillsCore: nextCore.join(', '),
    skillsTools: nextTools.join(', '),
    removed: Boolean(removedLabel),
    removedLabel,
  };
}

export function toggleSkillInResumeFields(
  skillsCore: string,
  skillsTools: string,
  category: SkillCategory,
  rawSkill: string,
): {
  skillsCore: string;
  skillsTools: string;
  action: 'added' | 'removed' | 'noop';
  label: string;
} {
  const label = cleanSkillLabel(rawSkill);
  const targetKey = normalizeSkillKey(label);
  if (!targetKey) {
    return { skillsCore, skillsTools, action: 'noop', label: '' };
  }

  if (isSkillSelected(skillsCore, skillsTools, label)) {
    const res = removeSkillFromResumeFields(skillsCore, skillsTools, label);
    return {
      skillsCore: res.skillsCore,
      skillsTools: res.skillsTools,
      action: res.removed ? 'removed' : 'noop',
      label: res.removedLabel ?? label,
    };
  }

  const res = addSkillToResumeFields(skillsCore, skillsTools, category, label);
  return {
    skillsCore: res.skillsCore,
    skillsTools: res.skillsTools,
    action: res.added ? 'added' : 'noop',
    label: res.label || label,
  };
}

export function buildRecommendedSkillPools(params: {
  skillsCore: string;
  skillsTools: string;
  jobPrepCoreSkills?: string[];
  jobPrepToolSkills?: string[];
  aiRecommendedSkills?: string[];
  roleCoreSkills: string[];
  roleToolSkills: string[];
}): {
  recommendedSkills: RecommendedSkillOption[];
  recommendedTools: RecommendedSkillOption[];
} {
  const seenKeys = new Set<string>(
    getSelectedSkillItems(params.skillsCore, params.skillsTools).map((item) => item.normalizedKey),
  );

  const recommendedSkills: RecommendedSkillOption[] = [];
  const pushOption = (
    target: RecommendedSkillOption[],
    raw: string,
    category: SkillCategory,
    source: RecommendedSkillOption['source'],
  ) => {
    const label = cleanSkillLabel(raw);
    const normalizedKey = normalizeSkillKey(label);
    if (!normalizedKey || seenKeys.has(normalizedKey)) return;
    seenKeys.add(normalizedKey);
    target.push({ label, normalizedKey, category, source });
  };

  for (const s of params.jobPrepCoreSkills ?? []) {
    pushOption(recommendedSkills, s, 'core', 'job_prep');
  }
  for (const s of params.aiRecommendedSkills ?? []) {
    pushOption(recommendedSkills, s, 'core', 'ai');
  }
  for (const s of params.roleCoreSkills) {
    pushOption(recommendedSkills, s, 'core', 'role');
  }

  const recommendedTools: RecommendedSkillOption[] = [];
  for (const s of params.jobPrepToolSkills ?? []) {
    pushOption(recommendedTools, s, 'tools', 'job_prep');
  }
  for (const s of params.roleToolSkills) {
    pushOption(recommendedTools, s, 'tools', 'role');
  }

  return { recommendedSkills, recommendedTools };
}
