const Joi = require('joi');

const schemas = {
  register: Joi.object({
    firstName: Joi.string().min(2).max(50).required(),
    lastName: Joi.string().min(2).max(50).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required(),
    company: Joi.string().min(2).max(100).required(),
    role: Joi.string().valid('service_provider', 'shipper', 'carrier', '3pl', 'freight', 'other').required()
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  createShipment: Joi.object({
    origin: Joi.object({
      address: Joi.string().required(),
      city: Joi.string().allow(''),
      state: Joi.string().allow(''),
      country: Joi.string().allow(''),
      postalCode: Joi.string().allow('')
    }).required(),
    destination: Joi.object({
      address: Joi.string().required(),
      city: Joi.string().allow(''),
      state: Joi.string().allow(''),
      country: Joi.string().allow(''),
      postalCode: Joi.string().allow('')
    }).required(),
    carrier: Joi.object({
      name: Joi.string().valid('DHL', 'FedEx', 'UPS', 'USPS', 'LogiTrack', 'Other').required(),
      service: Joi.string().allow('')
    }).required(),
    package: Joi.object({
      weight: Joi.number().positive().optional(),
      description: Joi.string().allow(''),
      value: Joi.number().positive().optional(),
      fragile: Joi.boolean().optional()
    }).optional(),
    priority: Joi.string().valid('standard', 'express', 'overnight').optional()
  })
};

const validate = (schema) => {
  return (req, res, next) => {
    const { error } = schemas[schema].validate(req.body, { abortEarly: false });
    
    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message.replace(/"/g, '')
      }));
      
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }
    
    next();
  };
};

module.exports = validate;
