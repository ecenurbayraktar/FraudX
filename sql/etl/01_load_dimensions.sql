INSERT INTO dw.dim_relative_time (relative_day, relative_hour) SELECT DISTINCT s."TransactionDT" / 86400, (s."TransactionDT" / 3600 % 24)::integer FROM staging.transactions s ON CONFLICT DO NOTHING;
INSERT INTO dw.dim_product (product_cd) SELECT DISTINCT s."ProductCD" FROM staging.transactions s ON CONFLICT DO NOTHING;
INSERT INTO dw.dim_card_profile (card1, card2, card3, card4, card5, card6) SELECT DISTINCT s."card1", s."card2", s."card3", s."card4", s."card5", s."card6" FROM staging.transactions s ON CONFLICT DO NOTHING;
INSERT INTO dw.dim_device (device_type, device_info) SELECT DISTINCT s."DeviceType", s."DeviceInfo" FROM staging.transactions s ON CONFLICT DO NOTHING;
INSERT INTO dw.dim_email_domain (email_domain) SELECT DISTINCT s."P_emaildomain" FROM staging.transactions s ON CONFLICT DO NOTHING;
INSERT INTO dw.dim_email_domain(email_domain) SELECT DISTINCT "R_emaildomain" FROM staging.transactions ON CONFLICT DO NOTHING;
