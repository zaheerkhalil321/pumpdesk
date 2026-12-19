import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../src/theme';
import { JobCard } from '../src/components/jobs/JobCard';
import { EmptyState, ContactDispatchButtons, SegmentedControl } from '../src/components/ui';
import { OperatorJob } from '../src/api/types';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('../src/hooks/useDispatchPhone', () => ({ useDispatchPhone: () => '+12075550168' }));
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: { View, Text },
    FadeInDown: { delay: () => ({ duration: () => ({}) }) },
    useAnimatedStyle: () => ({}),
    useSharedValue: (v: number) => ({ value: v }),
    withSpring: (v: number) => v,
    withTiming: (v: number) => v,
    Easing: { out: () => () => 0, cubic: () => 0 },
    interpolateColor: () => '',
  };
});
jest.mock('lucide-react-native', () => {
  const Icon = () => null;
  const names = ['Check', 'ArrowRight', 'AlertTriangle', 'ClipboardList', 'Compass', 'Package', 'Zap', 'MapPin', 'Truck', 'Droplets', 'MessageSquare', 'Phone', 'ChevronDown'];
  return Object.fromEntries([['__esModule', true], ...names.map((n) => [n, Icon])]);
});
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

function makeJob(overrides: Partial<OperatorJob> = {}): OperatorJob {
  return {
    id: 'job-1',
    jobNumber: 'ORD-1',
    jobName: 'Oak Hill Foundation',
    customerName: 'Accurate Concrete',
    site: { label: '24 Oak Hill Road, Litchfield', street: '24 Oak Hill Road', town: 'Litchfield', lat: null, lng: null },
    shop: { name: 'Yard', label: 'Yard', street: null, town: null, lat: null, lng: null },
    timezone: 'America/New_York',
    onSiteBy: '2026-11-19T12:00:00.000Z',
    leaveBy: null,
    pourStartsAt: '2026-11-19T15:00:00.000Z',
    pump: { unit: '02', label: '28m boom' },
    estimatedYards: 20,
    notesForOperator: null,
    powerLines: false,
    unfoldSide: null,
    equipment: [],
    siteContact: null,
    isCancelled: false,
    changedSinceSeen: false,
    acknowledgedAt: null,
    steps: { arrived_shop: null, departed_shop: null, arrived_site: null, started_pumping: null, finished_pumping: null, departed_site: null },
    ticketStatus: 'not_started',
    fromPreviousJob: false,
    askForSignature: true,
    ...overrides,
  };
}

async function renderWithApp(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return await render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('large text layouts', () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it('keeps the dispatch buttons side by side at normal text size', async () => {
    await renderWithApp(
      <EmptyState title="No jobs assigned today">
        <ContactDispatchButtons />
      </EmptyState>
    );
    expect(screen.getByTestId('contact-dispatch-buttons')).toHaveStyle({ flexDirection: 'row' });
  });

  it('stacks the dispatch buttons in the empty state at a large font scale', async () => {
    mockFontScale = 1.5;
    await renderWithApp(
      <EmptyState title="No jobs assigned today">
        <ContactDispatchButtons />
      </EmptyState>
    );
    expect(screen.getByTestId('contact-dispatch-buttons')).toHaveStyle({ flexDirection: 'column' });
    expect(screen.getByLabelText('Text Dispatch')).toHaveStyle({ width: '100%' });
    expect(screen.getByLabelText('Call Dispatch')).toHaveStyle({ width: '100%' });
    expect(screen.queryByText('View upcoming jobs')).toBeNull();
  });

  it('stacks the Today / Upcoming control at a large font scale', async () => {
    mockFontScale = 1.5;
    await renderWithApp(<SegmentedControl options={['Today', 'Upcoming']} selectedIndex={0} onChange={() => {}} />);
    expect(screen.getByLabelText('Today')).toHaveStyle({ width: '100%' });
    expect(screen.getByLabelText('Upcoming')).toHaveStyle({ width: '100%' });
  });

  it('lets the job card header wrap and shows both times at a large font scale', async () => {
    mockFontScale = 1.5;
    await renderWithApp(<JobCard job={makeJob()} role="next" onPress={() => {}} onAcknowledge={() => {}} />);
    expect(screen.getByTestId('job-card-head-row')).toHaveStyle({ flexWrap: 'wrap' });
    expect(screen.getByText('On site by 7:00 AM')).toBeTruthy();
    expect(screen.getByText('Pour starts')).toBeTruthy();
    expect(screen.getByLabelText('Acknowledge job')).toBeTruthy();
  });

  it('shows when to leave and when to be on site', async () => {
    await renderWithApp(
      <JobCard job={makeJob({ leaveBy: '2026-11-19T11:35:00.000Z' })} role="next" onPress={() => {}} />,
    );
    expect(screen.getByText('Leave by 6:35 AM · On site by 7:00 AM')).toBeTruthy();
  });

  it('shows only the pour time when there is no on-site time', async () => {
    await renderWithApp(<JobCard job={makeJob({ onSiteBy: null, leaveBy: '2026-11-19T11:35:00.000Z' })} role="next" onPress={() => {}} />);
    expect(screen.queryByText(/On site by|Leave by|shop/)).toBeNull();
  });
});

describe('special instructions gate Acknowledge on the job card', () => {
  it('disables Acknowledge until the box is ticked, with a hint', async () => {
    const onAcknowledge = jest.fn();
    const job = makeJob({ powerLines: true, unfoldSide: 'Driver side' });
    await renderWithApp(<JobCard job={job} role="next" onPress={() => {}} onAcknowledge={onAcknowledge} />);

    expect(screen.getByText('Power lines')).toBeTruthy();
    expect(screen.getByText('Unfold: Driver side')).toBeTruthy();
    expect(screen.getByText('Read and check the special instructions first.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Acknowledge job'));
    expect(onAcknowledge).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('I have read the special instructions for this job'));
    await waitFor(() =>
      expect(screen.queryByText('Read and check the special instructions first.')).toBeNull()
    );
    await fireEvent.press(screen.getByLabelText('Acknowledge job'));
    expect(onAcknowledge).toHaveBeenCalledWith('job-1');
  });

  it('shows no block and no checkbox for a job without special instructions', async () => {
    await renderWithApp(<JobCard job={makeJob()} role="next" onPress={() => {}} onAcknowledge={() => {}} />);
    expect(screen.queryByText('Special instructions')).toBeNull();
    expect(screen.queryByLabelText('I have read the special instructions for this job')).toBeNull();
  });

  it('keeps the instructions but drops the box after acknowledging', async () => {
    const job = makeJob({ powerLines: true, acknowledgedAt: '2026-11-19T11:00:00.000Z' });
    await renderWithApp(<JobCard job={job} role="next" onPress={() => {}} onAcknowledge={() => {}} />);
    expect(screen.getByText('Power lines')).toBeTruthy();
    expect(
      screen.queryByLabelText('I have read the special instructions for this job')
    ).toBeNull();
  });
});
