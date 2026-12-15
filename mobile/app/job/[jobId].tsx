import React, { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { clearPendingJobId, setPendingJobId } from '@/lib/pending-job-link';

/**
 * Deep link target for both iOS Universal Links (`https://pumpdesk-xi.vercel.app/job/<jobId>`)
 * and custom scheme (`pumpdesk://job/<jobId>`). Sends signed-in operators straight to the job,
 * and remembers the job across sign-in when signed out.
 */
export default function JobDeepLink() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading || !jobId) return;
    if (isAuthenticated) {
      clearPendingJobId();
    } else {
      setPendingJobId(jobId);
    }
  }, [isAuthenticated, isLoading, jobId]);

  if (!jobId) return <Redirect href="/(app)/(jobs)" />;
  if (isLoading) return null;
  if (!isAuthenticated) return <Redirect href="/(auth)/sign-in" />;
  return <Redirect href={{ pathname: '/(app)/(jobs)/[jobId]', params: { jobId } }} />;
}
