import React from 'react';
import { render } from '@testing-library/react-native';
import JobDeepLink from '../app/job/[jobId]';
import { clearPendingJobId, consumePendingJobId } from '../src/lib/pending-job-link';

const mockRedirect = jest.fn();
let mockParams: { jobId?: string } = {};
let mockAuth = { isAuthenticated: true, isLoading: false };

jest.mock('expo-router', () => ({
  Redirect: (props: { href: unknown }) => {
    mockRedirect(props.href);
    return null;
  },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('../src/hooks/useAuth', () => ({
  useAuth: () => mockAuth,
}));

describe('job deep link (https://pumpdesk-xi.vercel.app/job/<jobId> & pumpdesk://job/<jobId>)', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockAuth = { isAuthenticated: true, isLoading: false };
    clearPendingJobId();
  });

  it('redirects signed-in operators straight to the job screen', async () => {
    mockParams = { jobId: 'abc-123' };
    await render(<JobDeepLink />);
    expect(mockRedirect).toHaveBeenCalledWith({
      pathname: '/(app)/(jobs)/[jobId]',
      params: { jobId: 'abc-123' },
    });
    expect(consumePendingJobId()).toBeNull();
  });

  it('remembers the job id and sends signed-out operators to sign-in', async () => {
    mockAuth = { isAuthenticated: false, isLoading: false };
    mockParams = { jobId: 'abc-123' };
    await render(<JobDeepLink />);
    expect(mockRedirect).toHaveBeenCalledWith('/(auth)/sign-in');
    expect(consumePendingJobId()).toBe('abc-123');
    expect(consumePendingJobId()).toBeNull();
  });

  it('waits while auth state is loading', async () => {
    mockAuth = { isAuthenticated: false, isLoading: true };
    mockParams = { jobId: 'abc-123' };
    await render(<JobDeepLink />);
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('falls back to the Jobs list without an id', async () => {
    mockParams = {};
    await render(<JobDeepLink />);
    expect(mockRedirect).toHaveBeenCalledWith('/(app)/(jobs)');
  });
});
