import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Deep link target: `pumpdesk://job/<jobId>` (the link in the dispatch text). Sends the operator to
 * the job screen. Signed out, the app layout sends them on to sign-in, then the Jobs list.
 */
export default function JobDeepLink() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  if (!jobId) return <Redirect href="/(app)/(jobs)" />;
  return <Redirect href={{ pathname: '/(app)/(jobs)/[jobId]', params: { jobId } }} />;
}
