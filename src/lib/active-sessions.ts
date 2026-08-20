export interface DeviceSessionIdentity {
  id: string
  deviceKey?: string
}

export function activeDeviceCount(sessions: readonly DeviceSessionIdentity[]) {
  return new Set(sessions.map((session) => session.deviceKey?.trim() || session.id)).size
}
