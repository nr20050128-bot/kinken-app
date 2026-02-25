import { ParseResult } from "./parser";

export function formatResponse(result: ParseResult): string {
  switch (result.type) {
    case "result": {
      const lines: string[] = [];

      // 結論
      if (result.quantity > 1) {
        lines.push(
          `結論：${result.totalBuyPrice.toLocaleString()}円です。（${result.unitBuyPrice.toLocaleString()}円 × ${result.quantity}枚）`
        );
      } else {
        lines.push(`結論：${result.totalBuyPrice.toLocaleString()}円です。`);
      }

      // 根拠
      lines.push(`根拠：${result.basis}`);

      // 計算式（あれば）
      if (result.formula) {
        lines.push(`計算式：${result.formula}`);
      }

      // 注意（あれば）
      if (result.note) {
        lines.push(`注意：${result.note}`);
      }

      // 判定
      if (result.needsTeam) {
        lines.push(`判定：⚠査定チーム連携`);
      } else {
        lines.push(`判定：✅自己提示OK`);
      }

      return lines.join("\n");
    }

    case "not_buyable": {
      const lines = [`${result.ticketName}：買取不可`];
      if (result.note) {
        lines.push(`注意：${result.note}`);
      }
      return lines.join("\n");
    }

    case "need_info":
      return result.message;

    case "candidates": {
      const list = result.candidates
        .map((c, i) => `${i + 1}. ${c}`)
        .join("\n");
      return `もしかして…\n${list}\n\n${result.followUp}`;
    }

    case "not_found":
      return result.message;
  }
}
