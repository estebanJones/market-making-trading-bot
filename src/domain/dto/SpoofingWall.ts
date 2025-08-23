export interface SpoofingWall {
  isBidWallSpoofingDetected: boolean;
  isAskWallSpoofingDetected: boolean;
  askPrice?: number;
  bidPrice?: number;
}