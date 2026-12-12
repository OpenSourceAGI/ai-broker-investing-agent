declare module "xgboost_node" {
  type XgbNodeApi = {
    train(
      features: number[][],
      labels: number[],
      params: Record<string, unknown>
    ): Promise<void>;
    predict(features: number[][]): Promise<number[]>;
    saveModel(path: string): Promise<void>;
    loadModel(path: string): Promise<void>;
  };

  const xgboost: XgbNodeApi;
  export default xgboost;
}
