const API_BASE_URL = 'http://localhost:5000/api';

class ApiService {
  static async request(endpoint, options = {}) {
    const token = localStorage.getItem('logitrack_token');
    
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` })
      },
      credentials: 'include', // For HTTP-only cookies
      ...options
    };

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || `HTTP error! status: ${response.status}`);
      }
      
      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  // Authentication APIs
  static async login(credentials) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    });
  }

  static async register(userData) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  }

  static async getProfile() {
    return this.request('/auth/me');
  }

  // Home APIs
  static async getHomeData() {
    return this.request('/home');
  }

  // Tracking APIs
  static async trackShipment(trackingId) {
    return this.request(`/tracking/${trackingId}`);
  }

  static async createShipment(shipmentData) {
    return this.request('/tracking/create', {
      method: 'POST',
      body: JSON.stringify(shipmentData)
    });
  }

  static async getUserShipments(params = {}) {
    const queryString = new URLSearchParams(params).toString();
    return this.request(`/tracking/user/shipments?${queryString}`);
  }

  static async getRecentSearches() {
    return this.request('/tracking/user/recent-searches');
  }

  static async reportIssue(trackingId, issueData) {
    return this.request(`/tracking/${trackingId}/report`, {
      method: 'POST',
      body: JSON.stringify(issueData)
    });
  }

  static async updateShipmentStatus(trackingId, statusData) {
    return this.request(`/tracking/${trackingId}/status`, {
      method: 'PUT',
      body: JSON.stringify(statusData)
    });
  }
}

export default ApiService;
