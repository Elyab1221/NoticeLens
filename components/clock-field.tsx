'use client'

import { useId, useState } from 'react'
import { validTime } from '@/lib/event-time'
import { useLanguage } from './common'

// Native time pickers can display AM/PM even on a 24-hour page. Accept
// digits on a mobile numeric keyboard and normalize to the stored HH:mm.
export function ClockField({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  value: string
  onChange: (time: string) => void
  disabled?: boolean
}) {
  const id = useId()
  const { t } = useLanguage()
  const [touched, mark] = useState(false)
  const invalid = (touched || value.length >= 5) && !validTime(value)
  return (
    <div className="field clock-field">
      <label htmlFor={id}>
        {label} <small aria-hidden="true">{t('24 h', '24 ሰዓት')}</small>
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        maxLength={5}
        required
        aria-describedby={id + '-hint'}
        aria-invalid={invalid}
        disabled={disabled}
        placeholder="HH:mm"
        value={value}
        onChange={(e) => {
          const raw = e.target.value
          const next = /^\d{3,4}$/.test(raw) ? raw.slice(0, 2) + ':' + raw.slice(2) : raw
          onChange(next)
        }}
        onBlur={() => {
          if (/^\d:\d{2}$/.test(value)) onChange('0' + value)
          else if (/^\d{2}:\d$/.test(value) && +value.slice(0, 2) > 23)
            onChange('0' + value[0] + ':' + value[1] + value[3])
          mark(true)
        }}
      />
      <small
        id={id + '-hint'}
        role={invalid ? 'alert' : undefined}
        className={invalid ? 'clock-error' : 'sr-only'}
      >
        {t('Use 24-hour time, e.g. 17:00.', 'የ24 ሰዓት አቆጣጠር ይጠቀሙ፣ ለምሳሌ 17:00።')}
      </small>
    </div>
  )
}
