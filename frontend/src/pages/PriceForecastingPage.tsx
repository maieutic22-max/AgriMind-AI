import React from 'react';
import { MarketPriceForecasting } from '../modules/forecast/MarketPriceForecasting';

export const PriceForecastingPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <MarketPriceForecasting />
    </div>
  );
};

export default PriceForecastingPage;
