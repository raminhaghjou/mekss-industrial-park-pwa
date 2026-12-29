import { Button } from '@heroui/react';

export const SectionTabs = ({ tabs, active, onChange }) => (
  <div role="tablist" className="flex flex-wrap gap-2">
    {tabs.map((item) => (
      <Button key={item.id} role="tab" aria-selected={active === item.id} size="sm" variant={active === item.id ? 'primary' : 'tertiary'} className="rounded-xl" onPress={() => onChange(item.id)}>
        {item.label}
      </Button>
    ))}
  </div>
);
