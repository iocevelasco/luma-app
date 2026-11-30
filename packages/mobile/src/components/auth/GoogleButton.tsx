import { copy } from '../../copy/es';
import { Button } from '../../ui';
import { GoogleLogo } from './GoogleLogo';

/** Botón claro con la "G", el mismo lugar y peso que el de Google en la web. */
export function GoogleButton({
  onPress,
  loading,
  disabled,
  label = copy.google.signIn,
}: {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Button
      variant="light"
      icon={<GoogleLogo />}
      label={label}
      loading={loading}
      disabled={disabled}
      onPress={onPress}
    />
  );
}
