<?php

/**
 * @package     Joomla.API
 * @subpackage  com_weblinks
 *
 * @copyright   Copyright (C) 2005 - 2019 Open Source Matters, Inc. All rights reserved.
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

namespace Joomla\Component\Weblinks\Api\Controller;

use Joomla\CMS\Factory;
use Joomla\CMS\Filter\InputFilter;
use Joomla\CMS\MVC\Controller\ApiController;
use Joomla\CMS\Router\Exception\RouteNotFoundException;
use Joomla\CMS\User\User;
use Joomla\Component\Fields\Administrator\Helper\FieldsHelper;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;

// phpcs:disable PSR1.Files.SideEffects
\defined('_JEXEC') or die;
// phpcs:enable PSR1.Files.SideEffects

/**
 * The weblinks controller
 *
 * @since  5.1.0
 */
class WeblinksController extends ApiController
{
    /**
     * The content type of the item.
     *
     * @var    string
     * @since  5.1.0
     */
    protected $contentType = 'weblinks';

    /**
     * The default view for the display method.
     *
     * @var    string
     * @since  5.1.0
     */
    protected $default_view = 'weblinks';

    /**
     * Display a single link, restricting public access to viewable links.
     *
     * @param   integer|null  $id  The primary key of the item
     *
     * @return  static
     *
     * @since   5.1.0
     */
    public function displayItem($id = null)
    {
        $user = $this->app->getIdentity();

        if (!$user->authorise('core.admin')) {
            $id = $id ?? $this->input->get('id', 0, 'int');

            $this->assertViewable((int) $id, $user);
        }

        return parent::displayItem($id);
    }

    /**
     * Method to save a record.
     *
     * @param   integer  $recordKey  The primary key of the item (if exists)
     *
     * @return  integer  The record ID on success, false on failure
     *
     * @since   5.1.0
     */
    protected function save($recordKey = null)
    {
        $data = (array) json_decode($this->input->json->getRaw(), true);

        foreach (FieldsHelper::getFields('com_weblinks.weblink') as $field) {
            if (isset($data[$field->name])) {
                !isset($data['com_fields']) && $data['com_fields'] = [];

                $data['com_fields'][$field->name] = $data[$field->name];
                unset($data[$field->name]);
            }
        }

        $this->input->set('data', $data);

        return parent::save($recordKey);
    }

    /**
     * Weblinks list view amended to add filtering of data
     *
     * @return  static  A BaseController object to support chaining.
     *
     * @since   5.1.0
     */
    public function displayList()
    {
        $apiFilterInfo = $this->input->get('filter', [], 'array');
        $filter        = InputFilter::getInstance();

        if (\array_key_exists('category', $apiFilterInfo)) {
            $this->modelState->set('filter.category_id', $filter->clean($apiFilterInfo['category'], 'INT'));
        }

        if (\array_key_exists('search', $apiFilterInfo)) {
            $this->modelState->set('filter.search', $filter->clean($apiFilterInfo['search'], 'STRING'));
        }

        if (\array_key_exists('state', $apiFilterInfo)) {
            $this->modelState->set('filter.published', $filter->clean($apiFilterInfo['state'], 'INT'));
        }

        if (\array_key_exists('tag', $apiFilterInfo)) {
            $this->modelState->set('filter.tag', $filter->clean($apiFilterInfo['tag'], 'INT'));
        }

        if (\array_key_exists('language', $apiFilterInfo)) {
            $this->modelState->set('filter.language', $filter->clean($apiFilterInfo['language'], 'STRING'));
        }

        $user = $this->app->getIdentity();

        // Guests (public routes): only published items, within their publish dates,
        // in a published category.
        if ($user->guest) {
            $this->modelState->set('filter.require_published', true);
            $this->modelState->set('filter.publish_date', true);
            $this->modelState->set('filter.category_published', 1);
        }

        // Everyone except super users: respect the category view levels.
        // (The item view levels are already handled by the model with the core.admin check.)
        if (!$user->authorise('core.admin')) {
            $this->modelState->set('filter.category_access', $user->getAuthorisedViewLevels());
        }

        $apiListInfo = $this->input->get('list', [], 'array');

        if (\array_key_exists('ordering', $apiListInfo)) {
            $this->modelState->set('list.ordering', $filter->clean($apiListInfo['ordering'], 'STRING'));
        }

        if (\array_key_exists('direction', $apiListInfo)) {
            $this->modelState->set('list.direction', $filter->clean($apiListInfo['direction'], 'STRING'));
        }

        return parent::displayList();
    }

    /**
     * Ensure an anonymous request only reads a currently published and viewable link.
     *
     * @param   integer  $id    The primary key of the item
     * @param   User     $user  The current user
     *
     * @return  void
     *
     * @throws  RouteNotFoundException
     *
     * @since   5.1.0
     */
    private function assertViewable(int $id, User $user): void
    {
        $db = Factory::getContainer()->get(DatabaseInterface::class);

        $query = $db->createQuery()
            ->select(
                [
                    $db->quoteName('a.state'),
                    $db->quoteName('a.access'),
                    $db->quoteName('a.publish_up'),
                    $db->quoteName('a.publish_down'),
                    $db->quoteName('c.published', 'category_published'),
                    $db->quoteName('c.access', 'category_access'),
                ]
            )
            ->from($db->quoteName('#__weblinks', 'a'))
            ->join(
                'INNER',
                $db->quoteName('#__categories', 'c'),
                $db->quoteName('c.id') . ' = ' . $db->quoteName('a.catid')
            )
            ->where($db->quoteName('a.id') . ' = :id')
            ->bind(':id', $id, ParameterType::INTEGER);

        $db->setQuery($query);
        $item = $db->loadObject();

        if (!$item) {
            throw new RouteNotFoundException('Item does not exist');
        }

        $nowDate    = Factory::getDate()->toSql();
        $viewLevels = $user->getAuthorisedViewLevels();

        $notViewable = !\in_array((int) $item->access, $viewLevels, true)
            || !\in_array((int) $item->category_access, $viewLevels, true);

        if ($user->guest) {
            // Only for public routes: guests must never see unpublished items
            $nowDate = Factory::getDate()->toSql();

            $notViewable = $notViewable
                || (int) $item->state !== 1
                || (int) $item->category_published !== 1
                || ($item->publish_up !== null && $item->publish_up > $nowDate)
                || ($item->publish_down !== null && $item->publish_down < $nowDate);
        }

        if ($notViewable) {
            throw new RouteNotFoundException('Item does not exist');
        }
    }
}
