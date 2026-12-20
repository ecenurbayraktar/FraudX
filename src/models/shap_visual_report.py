"""FraudX: build a presentation-ready XAI summary from existing reports.
Run: python -m src.models.shap_visual_report
"""
import json
from pathlib import Path
import pandas as pd
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[2]
METRICS = ROOT / 'reports' / 'metrics'
FIGURES = ROOT / 'reports' / 'figures'


def main():
    gain_path = METRICS / 'feature_importance.csv'
    shap_path = METRICS / 'shap_global_importance.csv'
    local_path = METRICS / 'shap_local_examples.json'
    for path in (gain_path, shap_path, local_path):
        if not path.is_file():
            raise FileNotFoundError(f'Missing prerequisite: {path}')

    gain = pd.read_csv(gain_path)
    shap = pd.read_csv(shap_path)
    with local_path.open(encoding='utf-8') as f:
        local = json.load(f)

    for col in ('feature', 'importance_percent'):
        if col not in gain.columns:
            raise ValueError(f'Missing gain column: {col}')
    for col in ('feature', 'mean_abs_shap'):
        if col not in shap.columns:
            raise ValueError(f'Missing SHAP column: {col}')

    gain_top = gain.nlargest(10, 'importance_percent').iloc[::-1]
    shap_top = shap.nlargest(10, 'mean_abs_shap').iloc[::-1]

    FIGURES.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, 2, figsize=(15, 7))
    axes[0].barh(gain_top['feature'], gain_top['importance_percent'])
    axes[0].set_title('LightGBM Gain Importance — Top 10')
    axes[0].set_xlabel('Share of total gain (%)')
    axes[1].barh(shap_top['feature'], shap_top['mean_abs_shap'])
    axes[1].set_title('Mean Absolute SHAP — Top 10')
    axes[1].set_xlabel('Mean |SHAP| (raw score units)')
    fig.suptitle('FraudX — Global Model Explainability', fontsize=16)
    fig.tight_layout()
    chart_path = FIGURES / 'xai_global_comparison.png'
    fig.savefig(chart_path, dpi=180, bbox_inches='tight')
    plt.close(fig)

    summary = {
        'scope': 'Global importance computed on the existing validation sample; local examples selected from validation.',
        'gain_top_10': gain.nlargest(10, 'importance_percent')[['feature','importance_percent']].to_dict(orient='records'),
        'shap_top_10': shap.nlargest(10, 'mean_abs_shap')[['feature','mean_abs_shap']].to_dict(orient='records'),
        'local_examples': local,
        'interpretation_note': 'SHAP values are contributions to model raw scores, not changes in probability. Importance is not causality.',
    }
    output = METRICS / 'xai_summary.json'
    with output.open('w', encoding='utf-8') as f:
        json.dump(summary, f, indent=2, ensure_ascii=False)
    print('=== XAI VISUAL REPORT ===')
    print('Global chart:', chart_path)
    print('Summary JSON:', output)
    print('Top gain feature:', gain.nlargest(1, 'importance_percent').iloc[0]['feature'])
    print('Top SHAP feature:', shap.nlargest(1, 'mean_abs_shap').iloc[0]['feature'])
    print('Local example keys:', ', '.join(local.keys()) if isinstance(local, dict) else 'list')


if __name__ == '__main__':
    main()
