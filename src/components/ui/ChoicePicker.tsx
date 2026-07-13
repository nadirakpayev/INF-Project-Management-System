import {
  VisualSelect,
  type VisualSelectOption,
} from "./VisualSelect";

export type ChoicePickerOption<T extends string> = VisualSelectOption<T>;

interface ChoicePickerProps<T extends string> {
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  hideLabel?: boolean;
  label?: string;
  menuLabel?: string;
  onChange: (value: T) => void;
  options: readonly ChoicePickerOption<T>[];
  value: T;
}

export function ChoicePicker<T extends string>({
  ariaLabel,
  className,
  disabled = false,
  hideLabel = false,
  label,
  menuLabel = ariaLabel,
  onChange,
  options,
  value,
}: ChoicePickerProps<T>) {
  return (
    <VisualSelect
      ariaLabel={ariaLabel}
      className={className}
      disabled={disabled}
      hideLabel={hideLabel}
      label={label}
      menuLabel={menuLabel}
      onChange={onChange}
      options={options}
      value={value}
      variant="property"
    />
  );
}
