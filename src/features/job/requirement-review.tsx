import type { RequirementMatch } from './posting';

export function RequirementReview({
  requirements,
  selected,
  onToggle
}: {
  requirements: RequirementMatch[];
  selected: number[];
  onToggle: (index: number) => void;
}) {
  return (
    <section aria-labelledby='requirements-heading' className='space-y-5'>
      <div>
        <h2 id='requirements-heading' className='text-xl font-semibold'>
          Review requirements
        </h2>
        <p className='text-muted-foreground text-sm'>
          Select the requirements to prioritize. Tailoring uses selections with
          profile evidence. Review each excerpt to confirm it supports the
          requirement.
        </p>
      </div>
      {requirements.length === 0 && (
        <p className='text-muted-foreground text-sm'>
          No explicit requirements were found in this posting.
        </p>
      )}
      {(['required', 'preferred'] as const).map((importance) => {
        const entries = requirements
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item.importance === importance);
        if (!entries.length) return null;

        return (
          <fieldset key={importance} className='space-y-2'>
            <legend className='mb-2 font-medium'>
              {importance === 'required' ? 'Must-have' : 'Nice-to-have'}
            </legend>
            {entries.map(({ item, index }) => (
              <div key={item.term} className='rounded-lg border p-3'>
                <label className='flex cursor-pointer items-start gap-2 font-medium'>
                  <input
                    type='checkbox'
                    className='accent-primary mt-1 h-4 w-4 shrink-0'
                    checked={selected.includes(index)}
                    onChange={() => onToggle(index)}
                  />
                  {item.term}
                </label>
                <div className='text-muted-foreground mt-1 space-y-1 pl-6 text-sm'>
                  <p>Posting · {item.quote}</p>
                  <p>
                    {item.evidence
                      ? `${item.evidence.listed ? 'Listed in profile' : 'Profile match'} · ${item.evidence.section} · ${item.evidence.text}`
                      : 'No matching phrase in this profile'}
                  </p>
                </div>
              </div>
            ))}
          </fieldset>
        );
      })}
    </section>
  );
}
