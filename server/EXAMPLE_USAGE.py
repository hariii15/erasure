"""
SecureCycle AI - Dataset Usage Examples
========================================

Code snippets demonstrating common use cases for the synthetic dataset.
Each example is self-contained and ready to run.

Install dependencies:
    pip install pandas numpy scikit-learn matplotlib seaborn
"""

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (
    mean_squared_error, r2_score, classification_report, confusion_matrix
)


# ============================================================================
# EXAMPLE 1: Load and Explore Dataset
# ============================================================================

def example_1_load_and_explore():
    """Load the dataset and print basic statistics."""
    print("\n" + "="*70)
    print("EXAMPLE 1: Load and Explore Dataset")
    print("="*70)
    
    # Load the CSV
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Basic info
    print(f"\nDataset shape: {df.shape}")
    print(f"Memory usage: {df.memory_usage(deep=True).sum() / 1024**2:.1f} MB")
    
    # Data types
    print("\nColumn types:")
    print(df.dtypes)
    
    # Missing values
    print("\nMissing values:")
    print(df.isnull().sum().sum())
    
    # Device type distribution
    print("\nDevice Type Distribution:")
    print(df['DeviceType'].value_counts(normalize=True) * 100)
    
    # Summary statistics
    print("\nNumeric Summary:")
    print(df.describe().round(2))


# ============================================================================
# EXAMPLE 2: Analyze Correlations
# ============================================================================

def example_2_correlation_analysis():
    """Analyze correlations between numeric features."""
    print("\n" + "="*70)
    print("EXAMPLE 2: Correlation Analysis")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Select numeric columns
    numeric_cols = [
        'AgeYears', 'PowerOnHours', 'TemperatureC', 'BadSectors',
        'SmartErrors', 'HealthScore', 'RiskScore', 'FailureProbability'
    ]
    
    # Compute correlation matrix
    corr_matrix = df[numeric_cols].corr()
    
    # Print interesting correlations (abs > 0.5)
    print("\nStrong Correlations (|ρ| > 0.5):")
    for i in range(len(corr_matrix.columns)):
        for j in range(i+1, len(corr_matrix.columns)):
            corr = corr_matrix.iloc[i, j]
            if abs(corr) > 0.5:
                col1 = corr_matrix.columns[i]
                col2 = corr_matrix.columns[j]
                print(f"  {col1:20} ↔ {col2:20} : {corr:+.3f}")
    
    # Visualize correlation matrix
    plt.figure(figsize=(10, 8))
    sns.heatmap(corr_matrix, annot=True, fmt='.2f', cmap='coolwarm', center=0)
    plt.title('SecureCycle AI - Correlation Matrix')
    plt.tight_layout()
    plt.savefig('correlation_matrix.png', dpi=150)
    print("\n✓ Correlation matrix saved to correlation_matrix.png")


# ============================================================================
# EXAMPLE 3: Health Score Prediction (Regression)
# ============================================================================

def example_3_health_score_prediction():
    """Train model to predict HealthScore from device characteristics."""
    print("\n" + "="*70)
    print("EXAMPLE 3: Health Score Prediction (Regression)")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Features and target
    features = ['AgeYears', 'PowerOnHours', 'TemperatureC', 'BadSectors', 'SmartErrors']
    X = df[features]
    y = df['HealthScore']
    
    # Train-test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    
    # Train Random Forest model
    model = RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1)
    model.fit(X_train, y_train)
    
    # Predictions
    y_pred = model.predict(X_test)
    
    # Evaluation metrics
    rmse = np.sqrt(mean_squared_error(y_test, y_pred))
    r2 = r2_score(y_test, y_pred)
    
    print(f"\nModel Performance:")
    print(f"  RMSE: {rmse:.2f} points")
    print(f"  R² Score: {r2:.4f}")
    
    # Feature importance
    importance = pd.DataFrame({
        'Feature': features,
        'Importance': model.feature_importances_
    }).sort_values('Importance', ascending=False)
    
    print("\nFeature Importance:")
    print(importance.to_string(index=False))
    
    # Visualize predictions
    plt.figure(figsize=(10, 6))
    plt.scatter(y_test, y_pred, alpha=0.5, s=10)
    plt.plot([y_test.min(), y_test.max()], [y_test.min(), y_test.max()], 'r--', lw=2)
    plt.xlabel('Actual HealthScore')
    plt.ylabel('Predicted HealthScore')
    plt.title('Health Score Prediction: Actual vs Predicted')
    plt.grid(True, alpha=0.3)
    plt.tight_layout()
    plt.savefig('health_prediction.png', dpi=150)
    print("\n✓ Prediction plot saved to health_prediction.png")


# ============================================================================
# EXAMPLE 4: Failure Risk Classification
# ============================================================================

def example_4_failure_prediction():
    """Train binary classifier to predict device failure risk."""
    print("\n" + "="*70)
    print("EXAMPLE 4: Failure Risk Prediction (Classification)")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Create binary failure label: devices with high failure probability
    df['HighFailureRisk'] = (df['FailureProbability'] > 0.3).astype(int)
    
    # Features and target
    features = ['HealthScore', 'TemperatureC', 'SmartErrors', 'BadSectors', 'AgeYears']
    X = df[features]
    y = df['HighFailureRisk']
    
    # Handle class imbalance
    print(f"\nClass distribution:")
    print(f"  Low Risk:  {(y == 0).sum():6d} ({(y == 0).sum() / len(y) * 100:.1f}%)")
    print(f"  High Risk: {(y == 1).sum():6d} ({(y == 1).sum() / len(y) * 100:.1f}%)")
    
    # Train-test split (stratified)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    
    # Scale features
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)
    
    # Train Logistic Regression
    model = LogisticRegression(random_state=42, max_iter=1000)
    model.fit(X_train_scaled, y_train)
    
    # Predictions
    y_pred = model.predict(X_test_scaled)
    y_pred_proba = model.predict_proba(X_test_scaled)[:, 1]
    
    # Evaluation
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=['Low Risk', 'High Risk']))
    
    # Confusion matrix
    cm = confusion_matrix(y_test, y_pred)
    print(f"\nConfusion Matrix:")
    print(f"  TN: {cm[0,0]:6d}  FP: {cm[0,1]:6d}")
    print(f"  FN: {cm[1,0]:6d}  TP: {cm[1,1]:6d}")
    
    # Feature coefficients
    coef_df = pd.DataFrame({
        'Feature': features,
        'Coefficient': model.coef_[0]
    }).sort_values('Coefficient', key=abs, ascending=False)
    
    print("\nFeature Coefficients (Impact on Failure Risk):")
    print(coef_df.to_string(index=False))


# ============================================================================
# EXAMPLE 5: Sanitization Algorithm Recommendation
# ============================================================================

def example_5_algorithm_recommendation():
    """Analyze distribution of recommended sanitization algorithms."""
    print("\n" + "="*70)
    print("EXAMPLE 5: Sanitization Algorithm Analysis")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Algorithm distribution
    print("\nAlgorithm Distribution:")
    algo_dist = df['RecommendedAlgorithm'].value_counts()
    for algo, count in algo_dist.items():
        pct = count / len(df) * 100
        print(f"  {algo:35} : {count:6d} ({pct:5.1f}%)")
    
    # Average wipe time by algorithm
    print("\nAverage Wipe Time by Algorithm:")
    wipe_by_algo = df.groupby('RecommendedAlgorithm')['EstimatedWipeTimeMinutes'].agg([
        ('Count', 'count'),
        ('Mean', 'mean'),
        ('Min', 'min'),
        ('Max', 'max')
    ]).round(1)
    print(wipe_by_algo.to_string())
    
    # Devices requiring high-security sanitization
    high_security = df[df['ComplianceLevel'] == 'High']
    print(f"\nHigh Compliance Devices: {len(high_security):,} ({len(high_security)/len(df)*100:.1f}%)")
    print("  Recommended algorithms:")
    print(high_security['RecommendedAlgorithm'].value_counts().to_string())


# ============================================================================
# EXAMPLE 6: Wipe Time Estimation
# ============================================================================

def example_6_wipe_time_analysis():
    """Analyze factors affecting sanitization wipe time."""
    print("\n" + "="*70)
    print("EXAMPLE 6: Wipe Time Estimation")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Wipe time statistics
    print(f"\nWipe Time Statistics (minutes):")
    print(f"  Mean:   {df['EstimatedWipeTimeMinutes'].mean():8.1f}")
    print(f"  Median: {df['EstimatedWipeTimeMinutes'].median():8.1f}")
    print(f"  Std:    {df['EstimatedWipeTimeMinutes'].std():8.1f}")
    print(f"  Min:    {df['EstimatedWipeTimeMinutes'].min():8.1f}")
    print(f"  Max:    {df['EstimatedWipeTimeMinutes'].max():8.1f}")
    
    # By device type
    print(f"\nAverage Wipe Time by Device Type:")
    by_type = df.groupby('DeviceType')['EstimatedWipeTimeMinutes'].agg([
        ('Count', 'count'),
        ('Mean', 'mean'),
        ('Median', 'median')
    ]).round(1)
    print(by_type.to_string())
    
    # By algorithm
    print(f"\nAverage Wipe Time by Algorithm:")
    by_algo = df.groupby('RecommendedAlgorithm')['EstimatedWipeTimeMinutes'].agg([
        'mean', 'median'
    ]).round(1).sort_values('mean', ascending=False)
    print(by_algo.to_string())
    
    # Calculate total fleet wipe time (single-threaded)
    total_hours = df['EstimatedWipeTimeMinutes'].sum() / 60
    total_days = total_hours / 24
    print(f"\nTotal Fleet Sanitization (Single Threaded):")
    print(f"  {total_hours:,.0f} hours ({total_days:.0f} days)")
    print(f"  If parallelized across 10 systems: {total_days/10:.1f} days")


# ============================================================================
# EXAMPLE 7: Verification Pass/Fail Analysis
# ============================================================================

def example_7_verification_analysis():
    """Analyze factors affecting sanitization verification success."""
    print("\n" + "="*70)
    print("EXAMPLE 7: Verification Pass/Fail Analysis")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Overall statistics
    pass_count = (df['VerificationStatus'] == 'Pass').sum()
    fail_count = (df['VerificationStatus'] == 'Fail').sum()
    
    print(f"\nVerification Results:")
    print(f"  Pass: {pass_count:6d} ({pass_count/len(df)*100:5.1f}%)")
    print(f"  Fail: {fail_count:6d} ({fail_count/len(df)*100:5.1f}%)")
    
    # Pass rate by device type
    print(f"\nPass Rate by Device Type:")
    pass_by_type = df.groupby('DeviceType').apply(
        lambda x: (x['VerificationStatus'] == 'Pass').sum() / len(x) * 100
    ).sort_values(ascending=False)
    for device_type, pass_rate in pass_by_type.items():
        print(f"  {device_type:15} : {pass_rate:5.1f}%")
    
    # Pass rate by health score (bins)
    df['HealthBin'] = pd.cut(df['HealthScore'], bins=5, 
                             labels=['Very Poor', 'Poor', 'Fair', 'Good', 'Excellent'])
    print(f"\nPass Rate by Health Score:")
    pass_by_health = df.groupby('HealthBin').apply(
        lambda x: (x['VerificationStatus'] == 'Pass').sum() / len(x) * 100
    )
    for health_bin, pass_rate in pass_by_health.items():
        print(f"  {health_bin:15} : {pass_rate:5.1f}%")
    
    # Visualization
    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    
    # Plot 1: Pass/Fail by device type
    df.groupby(['DeviceType', 'VerificationStatus']).size().unstack().plot(
        kind='bar', ax=axes[0], color=['#d62728', '#2ca02c']
    )
    axes[0].set_title('Verification Status by Device Type')
    axes[0].set_ylabel('Count')
    axes[0].set_xlabel('Device Type')
    axes[0].legend(title='Status')
    
    # Plot 2: Pass rate by health
    pass_by_health.plot(kind='bar', ax=axes[1], color='#1f77b4')
    axes[1].set_title('Pass Rate by Health Score')
    axes[1].set_ylabel('Pass Rate (%)')
    axes[1].set_xlabel('Health Category')
    axes[1].set_ylim([0, 100])
    
    plt.tight_layout()
    plt.savefig('verification_analysis.png', dpi=150)
    print("\n✓ Verification analysis plot saved to verification_analysis.png")


# ============================================================================
# EXAMPLE 8: Risk Score Distribution
# ============================================================================

def example_8_risk_distribution():
    """Analyze risk score distribution across the fleet."""
    print("\n" + "="*70)
    print("EXAMPLE 8: Risk Score Distribution")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Create risk categories
    def categorize_risk(score):
        if score < 20:
            return 'Low'
        elif score < 40:
            return 'Medium'
        elif score < 60:
            return 'High'
        else:
            return 'Critical'
    
    df['RiskCategory'] = df['RiskScore'].apply(categorize_risk)
    
    # Risk distribution
    print("\nFleet Risk Distribution:")
    risk_dist = df['RiskCategory'].value_counts().sort_index()
    for risk_cat in ['Low', 'Medium', 'High', 'Critical']:
        count = (df['RiskCategory'] == risk_cat).sum()
        pct = count / len(df) * 100
        print(f"  {risk_cat:10} : {count:6d} ({pct:5.1f}%)")
    
    # Risk vs Device Type
    print("\nAverage Risk Score by Device Type:")
    risk_by_type = df.groupby('DeviceType')['RiskScore'].agg([
        ('Mean', 'mean'),
        ('Std', 'std'),
        ('Min', 'min'),
        ('Max', 'max')
    ]).round(1)
    print(risk_by_type.to_string())
    
    # Risk vs Compliance Level
    print("\nAverage Risk Score by Compliance Level:")
    risk_by_compliance = df.groupby('ComplianceLevel')['RiskScore'].agg([
        ('Mean', 'mean'),
        ('Count', 'count')
    ]).round(1)
    print(risk_by_compliance.to_string())
    
    # Visualize
    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    
    # Plot 1: Risk distribution histogram
    axes[0].hist(df['RiskScore'], bins=50, color='steelblue', edgecolor='black')
    axes[0].set_xlabel('Risk Score')
    axes[0].set_ylabel('Number of Devices')
    axes[0].set_title('Fleet Risk Score Distribution')
    axes[0].axvline(df['RiskScore'].mean(), color='red', linestyle='--', label='Mean')
    axes[0].legend()
    
    # Plot 2: Risk by device type (box plot)
    df.boxplot(column='RiskScore', by='DeviceType', ax=axes[1])
    axes[1].set_title('Risk Score Distribution by Device Type')
    axes[1].set_xlabel('Device Type')
    axes[1].set_ylabel('Risk Score')
    axes[1].get_figure().suptitle('')  # Remove automatic title
    
    plt.tight_layout()
    plt.savefig('risk_distribution.png', dpi=150)
    print("\n✓ Risk analysis plot saved to risk_distribution.png")


# ============================================================================
# EXAMPLE 9: Export Subsets for Specific Use Cases
# ============================================================================

def example_9_export_subsets():
    """Export device subsets for specific scenarios."""
    print("\n" + "="*70)
    print("EXAMPLE 9: Export Subsets for Specific Scenarios")
    print("="*70)
    
    df = pd.read_csv('securecycle_dataset.csv')
    
    # Subset 1: High-risk devices needing immediate attention
    high_risk = df[df['RiskScore'] > 60]
    high_risk.to_csv('devices_high_risk.csv', index=False)
    print(f"\n✓ High-risk devices ({len(high_risk)}): saved to devices_high_risk.csv")
    
    # Subset 2: Devices ready for reuse (high health, low risk)
    reuse_ready = df[(df['HealthScore'] > 80) & (df['RiskScore'] < 20)]
    reuse_ready.to_csv('devices_reuse_ready.csv', index=False)
    print(f"✓ Reuse-ready devices ({len(reuse_ready)}): saved to devices_reuse_ready.csv")
    
    # Subset 3: Large capacity HDDs requiring enterprise sanitization
    enterprise_hdd = df[(df['DeviceType'] == 'HDD') & 
                        (df['CapacityGB'] >= 2000) & 
                        (df['ComplianceLevel'] == 'High')]
    enterprise_hdd.to_csv('devices_enterprise_hdd.csv', index=False)
    print(f"✓ Enterprise HDD devices ({len(enterprise_hdd)}): " + 
          f"saved to devices_enterprise_hdd.csv")
    
    # Subset 4: Quick-wipe devices (under 30 minutes)
    quick_wipe = df[df['EstimatedWipeTimeMinutes'] < 30]
    quick_wipe.to_csv('devices_quick_wipe.csv', index=False)
    print(f"✓ Quick-wipe devices ({len(quick_wipe)}): saved to devices_quick_wipe.csv")


# ============================================================================
# MAIN EXECUTION
# ============================================================================

def main():
    """Run all examples."""
    print("\n" + "="*70)
    print("SecureCycle AI - Dataset Usage Examples")
    print("="*70)
    
    examples = [
        ("1", "Load and Explore", example_1_load_and_explore),
        ("2", "Correlation Analysis", example_2_correlation_analysis),
        ("3", "Health Score Prediction", example_3_health_score_prediction),
        ("4", "Failure Risk Prediction", example_4_failure_prediction),
        ("5", "Algorithm Analysis", example_5_algorithm_recommendation),
        ("6", "Wipe Time Analysis", example_6_wipe_time_analysis),
        ("7", "Verification Analysis", example_7_verification_analysis),
        ("8", "Risk Distribution", example_8_risk_distribution),
        ("9", "Export Subsets", example_9_export_subsets),
    ]
    
    print("\nAvailable examples:")
    for num, title, _ in examples:
        print(f"  {num}. {title}")
    
    print("\n" + "="*70)
    print("Running all examples...\n")
    
    for num, title, func in examples:
        try:
            func()
        except Exception as e:
            print(f"\n⚠ Error in Example {num}: {e}")
    
    print("\n" + "="*70)
    print("All examples completed!")
    print("="*70)
    print("\nGenerated files:")
    print("  - correlation_matrix.png")
    print("  - health_prediction.png")
    print("  - verification_analysis.png")
    print("  - risk_distribution.png")
    print("  - devices_high_risk.csv")
    print("  - devices_reuse_ready.csv")
    print("  - devices_enterprise_hdd.csv")
    print("  - devices_quick_wipe.csv")


if __name__ == '__main__':
    main()
