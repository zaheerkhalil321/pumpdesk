import { NextResponse } from 'next/server';

const DEFAULT_APPLE_TEAM_ID = '5K45DKVKNT';
const IOS_BUNDLE_ID = 'com.pumpdesk.operator';

export async function GET() {
  const teamId = process.env.APPLE_TEAM_ID?.trim() || DEFAULT_APPLE_TEAM_ID;
  const appId = `${teamId}.${IOS_BUNDLE_ID}`;

  const payload = {
    applinks: {
      apps: [],
      details: [
        {
          appID: appId,
          appIDs: [appId],
          paths: ['/job/*'],
          components: [
            {
              '/': '/job/*',
              comment: 'Opens assigned operator job directly in PumpDesk iOS app',
            },
          ],
        },
      ],
    },
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
