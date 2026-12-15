import React from 'react';
import { render } from '@testing-library/react-native';
import JobDeepLink from '../app/job/[jobId]';

const mockRedirect = jest.fn();
let mockParams: { jobId?: string } = {};
jest.mock('expo-router', () => ({
  Redirect: (props: { href: unknown }) => {
    mockRedirect(props.href);
    return null;
  },
  useLocalSearchParams: () => mockParams,
}));

describe('pumpdesk://job/<jobId>', () => {
  beforeEach(() => mockRedirect.mockClear());

  it('redirects to the job screen with the job id', async () => {
    mockParams = { jobId: 'abc-123' };
    await render(<JobDeepLink />);
    expect(mockRedirect).toHaveBeenCalledWith({
      pathname: '/(app)/(jobs)/[jobId]',
      params: { jobId: 'abc-123' },
    });
  });

  it('falls back to the Jobs list without an id', async () => {
    mockParams = {};
    await render(<JobDeepLink />);
    expect(mockRedirect).toHaveBeenCalledWith('/(app)/(jobs)');
  });
});
