import { createCockroachMode } from "./cockroach/index.js";

/**
 * 玩法注册表：后续新增玩法只需在此追加一项，
 * 叠加层渲染循环与设置页 Tab 会自动挂载。
 */
export const MODE_REGISTRY = [
  {
    id: "cockroach",
    label: "蟑螂",
    create: createCockroachMode,
  },
];
