import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';

// Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { FarmSetupPage } from './pages/FarmSetupPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { SmartIrrigationPage } from './pages/SmartIrrigationPage';
import { WhatIfSimulatorPage } from './pages/WhatIfSimulatorPage';
import { CropIntelligencePage } from './pages/CropIntelligencePage';
import { FarmManagementPage } from './pages/FarmManagementPage';
import { FarmLabourPage } from './pages/FarmLabourPage';
import { HarvestManagementPage } from './pages/HarvestManagementPage';
import { InventoryPage } from './pages/InventoryPage';
import { PriceForecastingPage } from './pages/PriceForecastingPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { AIAssistantPage } from './pages/AIAssistantPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Landing Page */}
          <Route path="/" element={<LandingPage />} />

          {/* Authentication Routes */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Protected Farm Workspace Routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/farm-setup" element={<FarmSetupPage />} />
              <Route path="/digital-twin" element={<DigitalTwinPage />} />
              <Route path="/smart-irrigation" element={<SmartIrrigationPage />} />
              <Route path="/irrigation" element={<Navigate to="/smart-irrigation" replace />} />
              <Route path="/what-if" element={<WhatIfSimulatorPage />} />
              <Route path="/what-if-simulator" element={<Navigate to="/what-if" replace />} />
              <Route path="/crop-intelligence" element={<CropIntelligencePage />} />
              <Route path="/farm-management" element={<FarmManagementPage />} />
              <Route path="/farm-labour" element={<FarmLabourPage />} />
              <Route path="/labour" element={<Navigate to="/farm-labour" replace />} />
              <Route path="/harvest-management" element={<HarvestManagementPage />} />
              <Route path="/harvest" element={<Navigate to="/harvest-management" replace />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/farm-inventory" element={<Navigate to="/inventory" replace />} />
              <Route path="/price-forecasting" element={<PriceForecastingPage />} />
              <Route path="/market-forecast" element={<Navigate to="/price-forecasting" replace />} />
              <Route path="/marketplace" element={<MarketplacePage />} />
              <Route path="/equipment-rental" element={<Navigate to="/marketplace" replace />} />
              <Route path="/equipment" element={<Navigate to="/marketplace" replace />} />
              <Route path="/ai-assistant" element={<AIAssistantPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
