-- Unified Data Management Table Schema
-- This table provides a consistent data access pattern for all data types

CREATE TABLE IF NOT EXISTS unified_data (
    id SERIAL PRIMARY KEY,
    table_name VARCHAR(100) NOT NULL,
    record_key VARCHAR(255) NOT NULL,
    data JSONB NOT NULL,
    source VARCHAR(100) DEFAULT 'manual',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(table_name, record_key)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_unified_table_key ON unified_data(table_name, record_key);
CREATE INDEX IF NOT EXISTS idx_unified_source ON unified_data(source);
CREATE INDEX IF NOT EXISTS idx_unified_created ON unified_data(created_at);

-- RLS policies for security
ALTER TABLE unified_data ENABLE ROW LEVEL SECURITY;

-- Policy for authenticated users
CREATE POLICY "Users can view all unified data" ON unified_data
    FOR SELECT USING (true);

CREATE POLICY "Users can insert unified data" ON unified_data
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Users can update unified data" ON unified_data
    FOR UPDATE USING (true);

CREATE POLICY "Users can delete unified data" ON unified_data
    FOR DELETE USING (true);

-- Function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_unified_data_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to automatically update updated_at
CREATE TRIGGER update_unified_data_updated_at
    BEFORE UPDATE ON unified_data
    FOR EACH ROW
    EXECUTE FUNCTION update_unified_data_updated_at();

-- Insert sample data for existing tables
INSERT INTO unified_data (table_name, record_key, data, source) VALUES
-- LinkedIn Facets (locations)
('linkedin_facets', 'AUSTRALIA_ID', '{"kind": "location", "code": "101452733", "name": "Australia"}', 'manual'),
('linkedin_facets', 'INDIA_ID', '{"kind": "location", "code": "102713980", "name": "India"}', 'manual'),
('linkedin_facets', 'UNITED_STATES_ID', '{"kind": "location", "code": "103644278", "name": "United States"}', 'manual'),
('linkedin_facets', 'GERMANY_ID', '{"kind": "location", "code": "101282230", "name": "Germany"}', 'manual'),
('linkedin_facets', 'UNITED_KINGDOM_ID', '{"kind": "location", "code": "101165590", "name": "United Kingdom"}', 'manual'),
('linkedin_facets', 'UAE_ID', '{"kind": "location", "code": "104305776", "name": "UAE"}', 'manual'),
('linkedin_facets', 'SINGAPORE_ID', '{"kind": "location", "code": "106808692", "name": "Singapore"}', 'manual'),
('linkedin_facets', 'SAUDI_ARABIA_ID', '{"kind": "location", "code": "105117694", "name": "Saudi Arabia"}', 'manual'),
('linkedin_facets', 'FRANCE_ID', '{"kind": "location", "code": "105015875", "name": "France"}', 'llm_resolved'),

-- LinkedIn Facets (industries)
('linkedin_facets', 'IT_SERVICES_ID', '{"kind": "industry", "code": "96", "name": "IT Services"}', 'manual'),
('linkedin_facets', 'COMPUTER_SOFTWARE_ID', '{"kind": "industry", "code": "4", "name": "Computer Software"}', 'manual'),
('linkedin_facets', 'CONSULTING_ID', '{"kind": "industry", "code": "73", "name": "Consulting"}', 'manual'),
('linkedin_facets', 'FINANCIAL_SERVICES_ID', '{"kind": "industry", "code": "43", "name": "Financial Services"}', 'manual'),
('linkedin_facets', 'EDUCATION_ID', '{"kind": "industry", "code": "69", "name": "Education"}', 'manual'),
('linkedin_facets', 'STAFFING_ID', '{"kind": "industry", "code": "85", "name": "Staffing"}', 'manual'),

-- LinkedIn Facets (companies)
('linkedin_facets', 'MICROSOFT_ID', '{"kind": "company", "code": "1035", "name": "Microsoft"}', 'manual'),
('linkedin_facets', 'IBM_ID', '{"kind": "company", "code": "1009", "name": "IBM"}', 'manual'),

-- LinkedIn Facets (members)
('linkedin_facets', 'SAMPLE_MEMBER_ID', '{"kind": "member", "code": "ACoAABxxQhcBjvkbLfRlixybbIloFTihfpCuYV0", "name": "Sample Member"}', 'manual')

ON CONFLICT (table_name, record_key) DO NOTHING;

-- Create a view for easy access to LinkedIn facets
CREATE OR REPLACE VIEW vw_linkedin_facets AS
SELECT 
    record_key,
    data->>'kind' as kind,
    data->>'code' as code,
    data->>'name' as name,
    source,
    created_at,
    updated_at
FROM unified_data 
WHERE table_name = 'linkedin_facets';

-- Create a view for session states
CREATE OR REPLACE VIEW vw_session_states AS
SELECT 
    record_key as session_id,
    data as state,
    source,
    created_at,
    updated_at
FROM unified_data 
WHERE table_name = 'session_state';

-- Create a view for users
CREATE OR REPLACE VIEW vw_users AS
SELECT 
    record_key as email,
    data->>'name' as name,
    data->>'role' as role,
    data as user_data,
    source,
    created_at,
    updated_at
FROM unified_data 
WHERE table_name = 'users';

-- Create a view for leads
CREATE OR REPLACE VIEW vw_leads AS
SELECT 
    record_key as lead_id,
    data->>'name' as name,
    data->>'company' as company,
    data->>'location' as location,
    data as lead_data,
    source,
    created_at,
    updated_at
FROM unified_data 
WHERE table_name = 'leads';
