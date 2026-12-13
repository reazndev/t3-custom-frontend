import { localSnoozeDate } from "@t3tools/client-runtime/state/thread-settled";
import { UsageDay } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { CalendarIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { weekStartsOn } from "../../timestampFormat";
import { Button } from "../ui/button";
import { Calendar } from "../ui/calendar";
import { Kbd } from "../ui/kbd";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { WINDOW_OPTIONS } from "./usageShortcuts";

export interface UsageDayRange {
  readonly sinceDay: UsageDay;
  readonly untilDay: UsageDay;
}

type WindowOption = (typeof WINDOW_OPTIONS)[number];

function dayToDate(day: string): Date {
  const [year = 0, month = 1, dayOfMonth = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, dayOfMonth);
}

/**
 * Presets on the left, a range calendar on the right. In the calendar the first click picks the
 * start and the second the end, in either order; DayPicker's own range mode extends the shown
 * range instead, which reads as nothing happening.
 */
export function UsagePeriodPicker({
  label,
  activeDays,
  range,
  shortcutFor,
  onSelectDays,
  onSelectRange,
}: {
  readonly label: ReactNode;
  /** The selected preset, or null while a custom range is shown. */
  readonly activeDays: number | null;
  readonly range: UsageDayRange;
  readonly shortcutFor: (option: WindowOption) => string | null;
  readonly onSelectDays: (days: number) => void;
  readonly onSelectRange: (range: UsageDayRange) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const nowMinute = useNowMinute();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<Date | null>(null);
  const selected = start
    ? { from: start, to: start }
    : { from: dayToDate(range.sinceDay), to: dayToDate(range.untilDay) };

  const close = () => {
    setStart(null);
    setOpen(false);
  };
  const pickDay = (day: Date) => {
    if (start === null) {
      setStart(day);
      return;
    }
    const [from, to] = start <= day ? [start, day] : [day, start];
    onSelectRange({
      sinceDay: UsageDay.make(localSnoozeDate(from)),
      untilDay: UsageDay.make(localSnoozeDate(to)),
    });
    close();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setStart(null);
      }}
    >
      <PopoverTrigger render={<Button aria-label={gt`Usage period`} size="sm" variant="ghost" />}>
        <CalendarIcon />
        {label}
        <ChevronDownIcon className="opacity-60" />
      </PopoverTrigger>
      <PopoverPopup align="end" padding="none" aria-label={gt`Choose usage period`}>
        <div className="flex">
          <div className="flex w-56 shrink-0 flex-col gap-0.5 border-e p-1.5">
            {WINDOW_OPTIONS.map((option) => {
              const active = option.days === activeDays;
              const shortcut = shortcutFor(option);
              return (
                <Button
                  key={option.days}
                  aria-pressed={active}
                  className="justify-between"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onSelectDays(option.days);
                    close();
                  }}
                >
                  {m(option.label)}
                  {active ? <CheckIcon /> : shortcut ? <Kbd>{shortcut}</Kbd> : null}
                </Button>
              );
            })}
          </div>
          <div className="flex flex-col gap-2 p-3">
            <Calendar
              mode="range"
              required
              numberOfMonths={2}
              showOutsideDays={false}
              selected={selected}
              defaultMonth={new Date(selected.to.getFullYear(), selected.to.getMonth() - 1)}
              {...(weekStartsOn === undefined ? {} : { weekStartsOn })}
              disabled={{ after: new Date(`${nowMinute}Z`) }}
              onSelect={(_range, day) => pickDay(day)}
            />
            <p className="text-center text-xs text-muted-foreground">
              {start === null ? gt`Pick a start date` : gt`Pick an end date`}
            </p>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
