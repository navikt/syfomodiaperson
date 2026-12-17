import { DatePicker, useDatepicker } from "@navikt/ds-react";
import { useController } from "react-hook-form";

import { StansSkjemaValues } from "@/sider/manglendemedvirkning/stans/StansSkjema";

const texts = {
  label: "Innstillingen gjelder fra",
  missingStansdatoError: "Du må velge en dato",
};

interface Props {
  varselSvarfrist: Date;
  onDateChange?: (date: Date | undefined) => void;
}

/** Date picker for stansdato, bound to the surrounding StansSkjema form. */
export function StansdatoDatePicker({ varselSvarfrist, onDateChange }: Props) {
  const { field, fieldState } = useController<StansSkjemaValues, "stansdato">({
    name: "stansdato",
    rules: {
      required: texts.missingStansdatoError,
    },
  });
  const { datepickerProps, inputProps } = useDatepicker({
    fromDate: varselSvarfrist,
    defaultSelected: field.value,
    onDateChange: (date: Date | undefined) => {
      field.onChange(date);
      onDateChange?.(date);
    },
  });

  return (
    <DatePicker {...datepickerProps} showWeekNumber>
      <DatePicker.Input
        {...inputProps}
        label={texts.label}
        error={fieldState.error?.message}
        size="small"
      />
    </DatePicker>
  );
}
