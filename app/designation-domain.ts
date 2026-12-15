export type DesignationOption = {
  id: string;
  name: string;
  active?: boolean;
  sort_order?: number;
};

export function mergeDesignationOption(
  current: DesignationOption[],
  created: DesignationOption,
): DesignationOption[] {
  const withoutDuplicate = current.filter((entry) => entry.id !== created.id);
  return [...withoutDuplicate, created].sort((a, b) => {
    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name, 'hi');
  });
}
