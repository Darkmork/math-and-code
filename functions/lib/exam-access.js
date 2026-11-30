export function canAccessPublishedExam(profile, level) {
    if (level !== 'M1' && level !== 'M2')
        return false;
    // Legacy accounts without a plan retain the conservative M1 default.
    if (!profile.guidePlan)
        return level === 'M1';
    return profile.guidePlan === 'M1M2' || profile.guidePlan === level;
}
