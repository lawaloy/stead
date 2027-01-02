import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StableTextInput } from '../../src/components/stable-text-input';
import { fetchAuthCountries, requestOtp } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth-state';
import { SamplePlan } from '../../src/components/sample-plan';
import { ScreenShell } from '../../src/components/screen-shell';
import {
  AuthCountryIso,
  defaultAuthCountryIso,
  fallbackAuthCountries,
  getAuthCountry,
  withDisplayPhoneExamples,
} from '../../src/lib/countries';
import { formatPhoneForDisplay } from '../../src/lib/phone';
import {
  getAuthErrorMessage,
  SESSION_EXPIRED_MESSAGE,
} from '../../src/lib/auth-feedback';
import {
  buildOtpRequestInput,
  resolveEffectiveCountryIso,
} from '../../src/lib/otp-request';

const initialE2ePhone = () => {
  // CI-only seed: Maestro/XCTest cannot reliably update this controlled RN field on iOS.
  const seed = process.env.EXPO_PUBLIC_E2E_PHONE?.trim();
  return seed ? formatPhoneForDisplay(seed, defaultAuthCountryIso) : '';
};

export default function RequestOtpScreen() {
  const [sample, setSample] = useState(false);
  const [phone, setPhone] = useState(initialE2ePhone);
  const [countryIso, setCountryIso] = useState<AuthCountryIso>(
    defaultAuthCountryIso,
  );
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');
  const router = useRouter();
  const {
    setPendingPhone,
    setPendingCountryIso,
    setPendingOtpRequestedAt,
    setDevOtpHint,
    sessionEndReason,
    clearSessionEndReason,
  } = useAuth();

  if (
    sessionEndReason === 'expired' &&
    sessionNotice !== SESSION_EXPIRED_MESSAGE
  ) {
    setSessionNotice(SESSION_EXPIRED_MESSAGE);
  }

  useEffect(() => {
    if (sessionEndReason !== 'expired') return;
    clearSessionEndReason();
  }, [sessionEndReason, clearSessionEndReason]);

  const countriesQuery = useQuery({
    queryKey: ['auth-countries'],
    queryFn: fetchAuthCountries,
    retry: 1,
  });
  const countries = withDisplayPhoneExamples(
    countriesQuery.data?.countries.length
      ? countriesQuery.data.countries
      : fallbackAuthCountries,
  );
  const effectiveCountryIso = resolveEffectiveCountryIso(countryIso, countries);
  const selectedCountry = getAuthCountry(effectiveCountryIso, countries);
  const requestInput = buildOtpRequestInput(phone, countryIso, countries);
  const normalizedPhone = requestInput?.phone ?? null;

  const validation =
    phone && !normalizedPhone
      ? 'Enter a valid phone number for the selected country'
      : '';

  const mutation = useMutation({
    mutationFn: async (input: { phone: string; countryIso: AuthCountryIso }) =>
      requestOtp(input.phone, input.countryIso),
    onSuccess: (data, input) => {
      setPendingPhone(input.phone);
      setPendingCountryIso(input.countryIso);
      setPendingOtpRequestedAt(Date.now());
      setDevOtpHint(data.otp || '');
      router.push('/(auth)/verify-otp');
    },
  });

  if (sample) return <SamplePlan onClose={() => setSample(false)} />;
  return (
    <ScreenShell title="Stead Login">
      {sessionNotice ? (
        <Text
          style={styles.notice}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {sessionNotice}
        </Text>
      ) : null}
      <Text style={styles.label}>Country</Text>
      <View style={styles.countrySelect}>
        <Pressable
          style={styles.countrySelectButton}
          accessibilityRole="button"
          accessibilityLabel="Choose country"
          accessibilityState={{ disabled: mutation.isPending }}
          disabled={mutation.isPending}
          onPress={() => setCountryMenuOpen((open) => !open)}
        >
          <Text style={styles.countrySelectText}>
            {selectedCountry.label} ({selectedCountry.dialCode})
          </Text>
          <Text style={styles.countrySelectIcon}>
            {countryMenuOpen ? '^' : 'v'}
          </Text>
        </Pressable>
        {countryMenuOpen ? (
          <View style={styles.countryMenu}>
            {countries.map((country) => (
              <Pressable
                key={country.iso}
                accessibilityRole="button"
                accessibilityState={{ disabled: mutation.isPending }}
                style={[
                  styles.countryOption,
                  country.iso === effectiveCountryIso &&
                    styles.countryOptionActive,
                ]}
                disabled={mutation.isPending}
                onPress={() => {
                  setCountryIso(country.iso);
                  setCountryMenuOpen(false);
                }}
              >
                <Text style={styles.countryOptionText}>
                  {country.label} {country.dialCode}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <Text style={styles.label}>Phone Number</Text>
      <StableTextInput
        testID="auth-phone"
        accessibilityLabel="Phone number"
        value={phone}
        onChangeText={(value) =>
          setPhone(formatPhoneForDisplay(value, effectiveCountryIso))
        }
        placeholder={selectedCountry.phoneExample}
        // number-pad (not phone-pad): still digits-only UX; phone-pad often lets
        // Maestro/XCTest inputText "succeed" on iOS without updating RN controlled state.
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="tel"
        editable={!mutation.isPending}
        style={styles.input}
      />
      <Text style={styles.helper}>
        {selectedCountry.label}: local number or full international number
      </Text>
      {validation ? (
        <Text
          accessibilityLiveRegion="assertive"
          accessibilityRole="alert"
          style={styles.error}
        >
          {validation}
        </Text>
      ) : null}
      {mutation.error ? (
        <Text
          accessibilityLiveRegion="assertive"
          accessibilityRole="alert"
          style={styles.error}
        >
          {getAuthErrorMessage(mutation.error, 'request')}
        </Text>
      ) : null}
      <Pressable
        testID="auth-request-otp"
        accessibilityRole="button"
        accessibilityState={{ disabled: !requestInput || mutation.isPending }}
        style={[
          styles.button,
          (!requestInput || mutation.isPending) && styles.buttonDisabled,
        ]}
        disabled={!requestInput || mutation.isPending}
        onPress={() => {
          if (!requestInput) return;
          mutation.mutate(requestInput);
        }}
      >
        <Text style={styles.buttonText}>
          {mutation.isPending ? 'Requesting...' : 'Request OTP'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={mutation.isPending}
        style={styles.sample}
        onPress={() => setSample(true)}
      >
        <Text style={styles.sampleLink}>Try a sample plan</Text>
      </Pressable>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', color: '#25324a' },
  helper: { color: '#60708a' },
  countrySelect: {
    position: 'relative',
    zIndex: 2,
  },
  countrySelectButton: {
    borderWidth: 1,
    borderColor: '#c8d1e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  countrySelectText: { color: '#25324a', fontWeight: '600' },
  countrySelectIcon: { color: '#60708a', fontSize: 12 },
  countryMenu: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#c8d1e1',
    borderRadius: 10,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  countryOption: { paddingHorizontal: 12, paddingVertical: 11 },
  countryOptionActive: { backgroundColor: '#e9f1ff' },
  countryOptionText: { color: '#25324a', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#c8d1e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#ffffff',
  },
  sample: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  sampleLink: { color: '#124f48', fontWeight: '700' },
  button: {
    backgroundColor: '#0f6fff',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: '#c02020' },
  notice: { color: '#8a5500', fontWeight: '700' },
});
